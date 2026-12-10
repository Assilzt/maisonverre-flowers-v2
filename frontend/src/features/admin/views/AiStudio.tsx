import { useState, type ReactNode } from "react";
import {
  Brain,
  Copy,
  Download,
  ImagePlus,
  Loader2,
  Mic,
  PenLine,
  Sparkles,
  X,
} from "lucide-react";
import { api } from "@/services/api";
import { compress } from "../products/ImageUploader";
import { toast } from "../ui/store";

type Result = { text?: string; src?: string; audio?: string };

const ask = (task: string, extra: Record<string, unknown> = {}) =>
  api<Result>("/api/orders", { resource: "ai", task, ...extra }, "PATCH");

/** Copy to clipboard with a toast. */
const copy = (text: string) =>
  void navigator.clipboard?.writeText(text).then(() => toast("تم النسخ"));

/** Runs one AI task with a busy state and error toast. */
function useTask() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result>({});
  const run = async (task: string, extra: Record<string, unknown> = {}) => {
    setBusy(true);
    try {
      setResult(await ask(task, extra));
    } catch (e) {
      toast(e instanceof Error ? e.message : "تعذر التوليد", { tone: "error" });
    } finally {
      setBusy(false);
    }
  };
  return { busy, result, run };
}

function Card({
  icon,
  title,
  sub,
  children,
}: {
  icon: ReactNode;
  title: string;
  sub: string;
  children: ReactNode;
}) {
  return (
    <section className="rep-card ai-card">
      <header>
        <span className="ai-icon">{icon}</span>
        <div>
          <h2>{title}</h2>
          <p className="rep-sub">{sub}</p>
        </div>
      </header>
      {children}
    </section>
  );
}

function RunButton({
  busy,
  onClick,
  children,
  disabled,
}: {
  busy: boolean;
  onClick: () => void;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className="ops-btn tinted"
      disabled={busy || disabled}
      onClick={onClick}
    >
      {busy ? (
        <Loader2 size={16} className="ops-spin" />
      ) : (
        <Sparkles size={16} />
      )}
      {children}
    </button>
  );
}

function TextResult({ text }: { text?: string }) {
  if (!text) return null;
  return (
    <div className="ai-result">
      <p>{text}</p>
      <button
        type="button"
        className="ops-btn small"
        onClick={() => copy(text)}
      >
        <Copy size={14} /> نسخ
      </button>
    </div>
  );
}

/** AI section: client insights, ad copy, product photos and voice-overs. */
export function AiStudio() {
  const insights = useTask();
  const writer = useTask();
  const image = useTask();
  const voice = useTask();
  const [product, setProduct] = useState("");
  const [kind, setKind] = useState<"captions" | "script">("captions");
  const [scene, setScene] = useState("");
  const [reference, setReference] = useState("");
  const [uploading, setUploading] = useState(false);
  const [speech, setSpeech] = useState("");
  const [speaker, setSpeaker] = useState("Kore");

  const upload = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    try {
      const { src } = await api<{ src: string }>(
        "/api/media",
        await compress(file)
      );
      setReference(src);
    } catch (e) {
      toast(e instanceof Error ? e.message : "تعذر رفع الصورة", {
        tone: "error",
      });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="rep ai-studio">
      <Card
        icon={<Brain size={20} />}
        title="ماذا يحدث مع زبائنك؟"
        sub="يقرأ أرقام آخر 30 يومًا (التأكيد، الإلغاء، المرتجعات، الولايات، الساعات والملاحظات) ويلخّصها مع خطوات عملية."
      >
        <RunButton
          busy={insights.busy}
          onClick={() => void insights.run("insights")}
        >
          {insights.result.text ? "حلّل من جديد" : "حلّل متجري"}
        </RunButton>
        <TextResult text={insights.result.text} />
      </Card>

      <div className="rep-grid">
        <Card
          icon={<PenLine size={20} />}
          title="نصوص إعلانات"
          sub="نصوص بالدارجة أو سكريبت فيديو قصير من وصف المنتج."
        >
          <div className="ai-seg" role="radiogroup" aria-label="نوع النص">
            {(
              [
                ["captions", "3 نصوص إعلان"],
                ["script", "سكريبت فيديو"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={kind === value}
                className={kind === value ? "is-on" : ""}
                onClick={() => setKind(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <textarea
            className="ops-input"
            rows={3}
            value={product}
            placeholder="مثال: علبة 4 أكياس بذور زهور (زينيا، كوزموس…) سهلة الزراعة، 1900 دج"
            onChange={e => setProduct(e.target.value)}
          />
          <RunButton
            busy={writer.busy}
            disabled={!product.trim()}
            onClick={() => void writer.run(kind, { input: product })}
          >
            اكتب
          </RunButton>
          <TextResult text={writer.result.text} />
        </Card>

        <Card
          icon={<ImagePlus size={20} />}
          title="صورة إعلانية"
          sub="صف المشهد، وأضف صورة منتجك ليبقى كما هو."
        >
          <textarea
            className="ops-input"
            rows={3}
            value={scene}
            placeholder="مثال: علبة البذور على طاولة حديقة مع أزهار ملونة وضوء الصباح"
            onChange={e => setScene(e.target.value)}
          />
          <div className="ai-ref">
            {reference ? (
              <span className="ai-thumb">
                <img src={reference} alt="صورة المنتج" />
                <button
                  type="button"
                  aria-label="إزالة الصورة"
                  onClick={() => setReference("")}
                >
                  <X size={14} />
                </button>
              </span>
            ) : (
              <label className="ops-btn">
                {uploading ? (
                  <Loader2 size={16} className="ops-spin" />
                ) : (
                  <ImagePlus size={16} />
                )}
                صورة المنتج (اختياري)
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={e => void upload(e.target.files?.[0])}
                />
              </label>
            )}
          </div>
          <RunButton
            busy={image.busy}
            disabled={!scene.trim() || uploading}
            onClick={() =>
              void image.run("image", { input: scene, image: reference })
            }
          >
            ولّد الصورة
          </RunButton>
          {image.result.src && (
            <div className="ai-media">
              <img src={image.result.src} alt="صورة مولّدة" />
              <div className="auto-row">
                <a
                  className="ops-btn small"
                  href={image.result.src}
                  download="ad-image.png"
                >
                  <Download size={14} /> تنزيل
                </a>
                <button
                  type="button"
                  className="ops-btn small"
                  onClick={() => copy(location.origin + image.result.src)}
                >
                  <Copy size={14} /> نسخ الرابط
                </button>
              </div>
            </div>
          )}
        </Card>

        <Card
          icon={<Mic size={20} />}
          title="تعليق صوتي"
          sub="يحوّل النص إلى صوت لإعلان فيديو أو رسالة صوتية للزبون."
        >
          <textarea
            className="ops-input"
            rows={3}
            maxLength={800}
            value={speech}
            placeholder="مثال: زيّن حديقتك بأربعة أنواع من الزهور… اطلب الآن والدفع عند الاستلام"
            onChange={e => setSpeech(e.target.value)}
          />
          <div className="auto-row">
            <select
              className="ops-input"
              value={speaker}
              aria-label="الصوت"
              onChange={e => setSpeaker(e.target.value)}
            >
              <option value="Kore">صوت امرأة هادئ</option>
              <option value="Aoede">صوت امرأة مشرق</option>
              <option value="Leda">صوت امرأة شابة</option>
              <option value="Puck">صوت رجل حيوي</option>
              <option value="Charon">صوت رجل عميق</option>
              <option value="Orus">صوت رجل واثق</option>
            </select>
            <RunButton
              busy={voice.busy}
              disabled={!speech.trim()}
              onClick={() =>
                void voice.run("voice", { input: speech, voice: speaker })
              }
            >
              ولّد الصوت
            </RunButton>
          </div>
          {voice.result.audio && (
            <div className="ai-media">
              <audio controls src={voice.result.audio} />
              <a
                className="ops-btn small"
                href={voice.result.audio}
                download="voice.wav"
              >
                <Download size={14} /> تنزيل
              </a>
            </div>
          )}
        </Card>
      </div>
      <p className="auto-foot">
        يعمل بمفتاح Gemini المحفوظ في الإعدادات. النصوص والتحليل والصوت متاحة
        غالبًا في الخطة المجانية؛ توليد الصور قد يحتاج تفعيل الفوترة في Google.
      </p>
    </div>
  );
}
