import { loadAutomation } from "../repositories/index.js";
import type { Response } from "../http/contracts.js";

const TASKS: Record<string, (input: string) => string> = {
  captions: input =>
    `أنت كاتب إعلانات لمتجر جزائري يبيع بالدفع عند الاستلام. اكتب 3 نصوص إعلانية قصيرة لفيسبوك وإنستغرام بالدارجة الجزائرية بحروف عربية، لكل نص سطر جذاب ثم سطران عن الفائدة ثم دعوة للطلب. لا تَعِد بأشياء غير مذكورة، ولا تخترع أسعارًا أو تخفيضات. افصل بين النصوص بسطر "---".\n\nالمنتج:\n${input}`,
  summary: input =>
    `لخّص ملاحظات وسجل هذا الطلب في 3 نقاط قصيرة بالعربية البسيطة، ثم اقترح الخطوة التالية في سطر واحد.\n\n${input}`,
};

/** Free-tier Google Gemini. The key is saved in Settings (write-only). */
export async function updateAi(
  response: Response,
  body: Record<string, unknown>
) {
  const task = String(body.task || "");
  const input = String(body.input || "").slice(0, 4000);
  const { geminiKey } = await loadAutomation();
  if (!geminiKey) {
    response.status(400).json({ error: "أضف مفتاح Gemini من الإعدادات أولًا" });
    return;
  }
  if (!TASKS[task] || !input.trim()) {
    response.status(400).json({ error: "طلب غير صالح" });
    return;
  }
  const model = process.env.GEMINI_MODEL || "gemini-flash-latest";
  const result = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": geminiKey,
      },
      signal: AbortSignal.timeout(30_000),
      body: JSON.stringify({
        contents: [{ parts: [{ text: TASKS[task](input) }] }],
        generationConfig: { temperature: 0.8, maxOutputTokens: 900 },
      }),
    }
  ).catch(() => null);
  const data = (await result?.json().catch(() => null)) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    error?: { message?: string };
  } | null;
  const text = data?.candidates?.[0]?.content?.parts
    ?.map(p => p.text || "")
    .join("")
    .trim();
  if (!result?.ok || !text) {
    response.status(502).json({
      error:
        result?.status === 429
          ? "انتهى الحد المجاني لهذا اليوم؛ حاول لاحقًا"
          : "تعذر الوصول إلى Gemini؛ تحقق من المفتاح",
    });
    return;
  }
  response.status(200).json({ text });
}
