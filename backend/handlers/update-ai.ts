import { loadAutomation, sql } from "../repositories/index.js";
import { readMedia, saveMedia } from "../services/media.js";
import type { Response } from "../http/contracts.js";

const TEXT_MODEL = () => process.env.GEMINI_MODEL || "gemini-flash-latest";
const IMAGE_MODEL = () =>
  process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";
const TTS_MODEL = () =>
  process.env.GEMINI_TTS_MODEL || "gemini-2.5-flash-preview-tts";
const VOICES = ["Kore", "Puck", "Aoede", "Charon", "Leda", "Orus"];

const PROMPTS: Record<string, (input: string) => string> = {
  captions: input =>
    `أنت كاتب إعلانات لمتجر جزائري يبيع بالدفع عند الاستلام. اكتب 3 نصوص إعلانية قصيرة لفيسبوك وإنستغرام بالدارجة الجزائرية بحروف عربية، لكل نص سطر جذاب ثم سطران عن الفائدة ثم دعوة للطلب. لا تَعِد بأشياء غير مذكورة، ولا تخترع أسعارًا أو تخفيضات. افصل بين النصوص بسطر "---".\n\nالمنتج:\n${input}`,
  summary: input =>
    `لخّص ملاحظات وسجل هذا الطلب في 3 نقاط قصيرة بالعربية البسيطة، ثم اقترح الخطوة التالية في سطر واحد.\n\n${input}`,
  script: input =>
    `اكتب سكريبت فيديو إعلاني قصير (20 إلى 30 ثانية) بالدارجة الجزائرية بحروف عربية لمتجر يبيع بالدفع عند الاستلام: مشهد بمشهد، لكل مشهد ما يظهر في الصورة وما يُقال. ابدأ بجملة تشد الانتباه في أول 3 ثوانٍ وانتهِ بدعوة للطلب. لا تخترع أسعارًا أو وعودًا.\n\nالمنتج:\n${input}`,
};

class AiError extends Error {
  constructor(
    message: string,
    public code = 502
  ) {
    super(message);
  }
}

type Part = {
  text?: string;
  inlineData?: { mimeType: string; data: string };
};

/**
 * One call to Gemini. Classic keys (AIza…) go in x-goog-api-key; if Google
 * refuses a newer key (AQ.…) there, it is tried once as a bearer token.
 */
async function gemini(
  key: string,
  model: string,
  body: Record<string, unknown>
): Promise<Part[]> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const call = (auth: Record<string, string>) =>
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      signal: AbortSignal.timeout(55_000),
      body: JSON.stringify(body),
    }).catch(() => null);
  let result = await call({ "x-goog-api-key": key });
  if (
    result &&
    [400, 401, 403].includes(result.status) &&
    !key.startsWith("AIza")
  )
    result = (await call({ Authorization: `Bearer ${key}` })) || result;
  if (!result) throw new AiError("تعذر الوصول إلى Gemini؛ حاول مرة أخرى");
  const data = (await result.json().catch(() => null)) as {
    candidates?: Array<{ content?: { parts?: Part[] }; finishReason?: string }>;
    error?: { message?: string; status?: string };
  } | null;
  if (!result.ok) {
    const text = data?.error?.message || "";
    if (result.status === 429)
      throw new AiError(
        /free|quota.*0|limit: 0/i.test(text)
          ? "هذه الميزة غير متاحة في الخطة المجانية لمفتاحك؛ فعّل الفوترة في Google AI Studio أو استعمل ميزة أخرى"
          : "انتهى الحد المجاني لهذا اليوم؛ حاول لاحقًا",
        429
      );
    if (
      [400, 401, 403].includes(result.status) &&
      /key|auth|credential|permission/i.test(text)
    )
      throw new AiError("مفتاح Gemini مرفوض؛ تحقق منه في الإعدادات", 400);
    if (result.status === 404)
      throw new AiError("نموذج Gemini غير متاح لهذا المفتاح", 400);
    throw new AiError("تعذر التوليد؛ جرّب صياغة أخرى");
  }
  const parts = data?.candidates?.[0]?.content?.parts || [];
  if (!parts.length)
    throw new AiError("رفض Gemini هذا الطلب؛ جرّب وصفًا آخر", 422);
  return parts;
}

const textOf = (parts: Part[]) =>
  parts
    .map(part => part.text || "")
    .join("")
    .trim();

/** Gemini TTS returns raw 16-bit mono PCM; browsers need a WAV header. */
function wav(pcm: Buffer, rate = 24000) {
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

/** Store numbers for the last 30 days, gathered here so the AI sees facts. */
async function storeFacts() {
  const since = "30 days";
  const [totals] = await sql!`SELECT COUNT(*)::int AS orders,
      COUNT(*) FILTER (WHERE status='abandoned')::int AS abandoned_forms,
      COUNT(*) FILTER (WHERE status IN ('confirmed','shipped','delivered','returned') OR ecotrack_tracking IS NOT NULL)::int AS confirmed,
      COUNT(*) FILTER (WHERE status='cancelled')::int AS cancelled,
      COUNT(*) FILTER (WHERE status='not_responding')::int AS not_responding,
      COUNT(*) FILTER (WHERE status='delivered')::int AS delivered,
      COUNT(*) FILTER (WHERE status='returned')::int AS returned,
      COALESCE(ROUND(AVG(quantity),2),0)::float AS avg_quantity,
      COALESCE(ROUND(AVG(price)),0)::int AS avg_price,
      COUNT(*) FILTER (WHERE delivery_type='stop_desk')::int AS stop_desk
    FROM atlasio_orders WHERE status<>'trashed' AND created_at>NOW()-${since}::interval`;
  const contact =
    await sql!`SELECT contact_result AS result, COUNT(*)::int AS count FROM atlasio_orders WHERE status<>'trashed' AND created_at>NOW()-${since}::interval AND contact_result IS NOT NULL AND contact_result<>'' GROUP BY 1 ORDER BY 2 DESC LIMIT 10`;
  const wilayas =
    await sql!`SELECT regexp_replace(COALESCE(wilaya,'?'),'^\\s*\\d+\\s*-\\s*','') AS wilaya, COUNT(*)::int AS orders, COUNT(*) FILTER (WHERE status='delivered')::int AS delivered, COUNT(*) FILTER (WHERE status='returned')::int AS returned, COUNT(*) FILTER (WHERE status='cancelled')::int AS cancelled FROM atlasio_orders WHERE status NOT IN ('trashed','abandoned') AND created_at>NOW()-${since}::interval GROUP BY 1 ORDER BY 2 DESC LIMIT 10`;
  const hours =
    await sql!`SELECT EXTRACT(HOUR FROM created_at AT TIME ZONE 'Africa/Algiers')::int AS hour, COUNT(*)::int AS orders FROM atlasio_orders WHERE status<>'trashed' AND created_at>NOW()-${since}::interval GROUP BY 1 ORDER BY 2 DESC LIMIT 5`;
  const products =
    await sql!`SELECT COALESCE(order_snapshot->>'name', product_slug) AS product, quantity, COUNT(*)::int AS orders FROM atlasio_orders WHERE status NOT IN ('trashed','abandoned') AND created_at>NOW()-${since}::interval GROUP BY 1,2 ORDER BY 3 DESC LIMIT 8`;
  const notes =
    await sql!`SELECT e.message FROM atlasio_order_events e JOIN atlasio_orders o ON o.id=e.order_id WHERE e.event_type IN ('note','contact','status') AND e.created_at>NOW()-${since}::interval ORDER BY e.created_at DESC LIMIT 40`;
  return {
    period: "آخر 30 يومًا",
    totals,
    contactResults: contact,
    topWilayas: wilayas,
    busiestHours: hours,
    offersChosen: products,
    recentNotes: notes.map(row => String(row.message).slice(0, 160)),
  };
}

/** AI tools in the dashboard, all through the store's own Gemini key. */
export async function updateAi(
  response: Response,
  body: Record<string, unknown>
) {
  const task = String(body.task || "");
  const input = String(body.input || "").slice(0, 4000);
  try {
    const { geminiKey } = await loadAutomation();
    if (!geminiKey)
      throw new AiError("أضف مفتاح Gemini من الإعدادات أولًا", 400);

    if (PROMPTS[task]) {
      if (!input.trim()) throw new AiError("اكتب وصفًا أولًا", 400);
      const parts = await gemini(geminiKey, TEXT_MODEL(), {
        contents: [{ parts: [{ text: PROMPTS[task](input) }] }],
        generationConfig: { temperature: 0.8, maxOutputTokens: 1200 },
      });
      response.status(200).json({ text: textOf(parts) });
      return;
    }

    if (task === "insights") {
      const facts = await storeFacts();
      const parts = await gemini(geminiKey, TEXT_MODEL(), {
        contents: [
          {
            parts: [
              {
                text: `أنت مستشار تجارة إلكترونية في الجزائر (الدفع عند الاستلام، تأكيد هاتفي، شركات توصيل). هذه أرقام متجر حقيقية بصيغة JSON. حلّلها بالعربية البسيطة:\n1) ملخص الوضع في 3 أسطر.\n2) ماذا يحدث مع الزبائن: لماذا يلغون أو لا يردون أو يرجعون الطرود، وأي الولايات والساعات أفضل.\n3) أكبر 3 مشاكل بالأرقام.\n4) 5 خطوات عملية لهذا الأسبوع مرتبة حسب الأثر.\nاعتمد على الأرقام فقط ولا تخترع شيئًا؛ إن كانت البيانات قليلة فقل ذلك.\n\n${JSON.stringify(facts)}`,
              },
            ],
          },
        ],
        generationConfig: { temperature: 0.4, maxOutputTokens: 1800 },
      });
      response.status(200).json({ text: textOf(parts) });
      return;
    }

    if (task === "image") {
      if (!input.trim()) throw new AiError("صف الصورة التي تريدها", 400);
      const parts: Part[] = [
        {
          text: `${input}\n\nصورة إعلانية واقعية لمنتج، إضاءة طبيعية ناعمة، بدون نصوص مكتوبة داخل الصورة.`,
        },
      ];
      // Optional product photo from the media library, to keep it accurate.
      const ref = String(body.image || "").match(/id=([a-f0-9]{24})$/)?.[1];
      const file = ref ? await readMedia(ref) : null;
      if (file)
        parts.push({
          inlineData: {
            mimeType: file.contentType,
            data: file.bytes.toString("base64"),
          },
        });
      const out = await gemini(geminiKey, IMAGE_MODEL(), {
        contents: [{ parts }],
        generationConfig: { responseModalities: ["IMAGE", "TEXT"] },
      });
      const image = out.find(part => part.inlineData?.data)?.inlineData;
      if (!image)
        throw new AiError(
          textOf(out) || "لم تُولَّد صورة؛ جرّب وصفًا آخر",
          422
        );
      const type = ["image/png", "image/jpeg", "image/webp"].includes(
        image.mimeType
      )
        ? image.mimeType
        : "image/png";
      const saved = await saveMedia(type, image.data);
      response.status(200).json({ src: saved.src });
      return;
    }

    if (task === "voice") {
      const text = input.slice(0, 800).trim();
      if (!text) throw new AiError("اكتب النص الذي سيُقرأ", 400);
      const voice = VOICES.includes(String(body.voice))
        ? String(body.voice)
        : "Kore";
      const out = await gemini(geminiKey, TTS_MODEL(), {
        contents: [
          {
            parts: [
              {
                text: `اقرأ هذا النص بصوت دافئ وواضح وبلهجة جزائرية طبيعية، كإعلان قصير:\n${text}`,
              },
            ],
          },
        ],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } },
          },
        },
      });
      const audio = out.find(part => part.inlineData?.data)?.inlineData;
      if (!audio) throw new AiError("لم يُولَّد الصوت؛ حاول مرة أخرى", 422);
      const rate = Number(audio.mimeType.match(/rate=(\d+)/)?.[1]) || 24000;
      const bytes = audio.mimeType.includes("wav")
        ? Buffer.from(audio.data, "base64")
        : wav(Buffer.from(audio.data, "base64"), rate);
      response
        .status(200)
        .json({ audio: "data:audio/wav;base64," + bytes.toString("base64") });
      return;
    }
    throw new AiError("طلب غير صالح", 400);
  } catch (error) {
    if (error instanceof AiError)
      response.status(error.code).json({ error: error.message });
    else
      response
        .status(500)
        .json({
          error: error instanceof Error ? error.message : "تعذر التوليد",
        });
  }
}
