import { useEffect, useState } from "react";
import {
  Bot,
  Copy,
  FileSpreadsheet,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { api } from "@/services/api";
import { toast } from "../ui/store";

type Status = {
  blockedPhones: string;
  aiConfigured: boolean;
  sheetsKey: string;
};

/** Free automations: Telegram buttons, blocklist, Gemini and Google Sheets. */
export function AutomationSettings() {
  const [status, setStatus] = useState<Status | null>(null);
  const [blocked, setBlocked] = useState("");
  const [aiKey, setAiKey] = useState("");
  const [busy, setBusy] = useState("");
  useEffect(() => {
    api<Status>("/api/orders?resource=settings")
      .then(data => {
        setStatus(data);
        setBlocked(data.blockedPhones || "");
      })
      .catch(() => {});
  }, []);
  const save = async (patch: Record<string, unknown>, done: string) => {
    setBusy(Object.keys(patch)[0]);
    try {
      const data = await api<Status>(
        "/api/orders",
        { resource: "settings", ...patch },
        "PATCH"
      );
      setStatus(data);
      setBlocked(data.blockedPhones || "");
      toast(done);
    } catch (e) {
      toast(e instanceof Error ? e.message : "تعذر الحفظ", { tone: "error" });
    } finally {
      setBusy("");
    }
  };
  const connectTelegram = async () => {
    setBusy("telegram");
    try {
      await api("/api/telegram", { action: "connect" });
      toast("تم ربط أزرار تيليغرام");
    } catch (e) {
      toast(e instanceof Error ? e.message : "تعذر ربط تيليغرام", {
        tone: "error",
      });
    } finally {
      setBusy("");
    }
  };
  const sheetUrl = status?.sheetsKey
    ? `${location.origin}/api/orders?resource=csv&key=${status.sheetsKey}`
    : "";
  const formula = sheetUrl ? `=IMPORTDATA("${sheetUrl}")` : "";
  return (
    <section className="ops auto-card">
      <h3>الأتمتة</h3>
      <p className="auto-sub">أدوات مجانية تعمل وحدها وتوفّر وقت الاتصال.</p>

      <div className="auto-item">
        <Bot size={20} />
        <div>
          <strong>أزرار تيليغرام وتقرير الصباح</strong>
          <p>
            كل طلب جديد يصل مع زرّي ✅ تأكيد و❌ إلغاء. ويصلك كل صباح ملخص
            الأمس. اضغط مرة واحدة بعد ضبط البوت.
          </p>
        </div>
        <button
          type="button"
          className="ops-btn tinted"
          disabled={busy === "telegram"}
          onClick={() => void connectTelegram()}
        >
          ربط الأزرار
        </button>
      </div>

      <div className="auto-item stack">
        <ShieldAlert size={20} />
        <div>
          <strong>أرقام محظورة</strong>
          <p>
            رقم في كل سطر. تظهر طلباتها بعلامة «رقم محظور»، ومعها تنبيه للأرقام
            التي رجعت لها طرود من قبل.
          </p>
          <textarea
            className="ops-input"
            dir="ltr"
            rows={3}
            value={blocked}
            placeholder={"0550123456\n0661234567"}
            onChange={e => setBlocked(e.target.value)}
          />
          <button
            type="button"
            className="ops-btn"
            disabled={busy === "blockedPhones"}
            onClick={() =>
              void save({ blockedPhones: blocked }, "تم حفظ القائمة")
            }
          >
            حفظ القائمة
          </button>
        </div>
      </div>

      <div className="auto-item stack">
        <Sparkles size={20} />
        <div>
          <strong>
            ذكاء اصطناعي (Gemini مجاني){" "}
            <span
              className={
                "ops-badge " + (status?.aiConfigured ? "green" : "gray")
              }
            >
              {status?.aiConfigured ? "مفعّل" : "غير مفعّل"}
            </span>
          </strong>
          <p>
            يكتب نصوص إعلانات بالدارجة من صفحة المنتج، ويلخّص سجل الطلب. خذ
            مفتاحًا مجانيًا من aistudio.google.com ← Get API key.
          </p>
          <form
            className="auto-row"
            onSubmit={e => {
              e.preventDefault();
              if (aiKey.trim())
                void save({ geminiKey: aiKey.trim() }, "تم حفظ المفتاح").then(
                  () => setAiKey("")
                );
            }}
          >
            <input
              className="ops-input"
              type="password"
              dir="ltr"
              autoComplete="off"
              value={aiKey}
              placeholder={
                status?.aiConfigured
                  ? "محفوظ — أدخل مفتاحًا جديدًا لاستبداله"
                  : "AIza…"
              }
              onChange={e => setAiKey(e.target.value)}
            />
            <button type="submit" className="ops-btn" disabled={!aiKey.trim()}>
              حفظ
            </button>
            {status?.aiConfigured && (
              <button
                type="button"
                className="ops-btn plain danger-text"
                onClick={() => void save({ geminiKey: "" }, "تم حذف المفتاح")}
              >
                حذف
              </button>
            )}
          </form>
        </div>
      </div>

      <div className="auto-item stack">
        <FileSpreadsheet size={20} />
        <div>
          <strong>نسخة الطلبات في Google Sheets</strong>
          <p>
            ألصق هذه الصيغة في خلية A1 بجدول جديد، فتتحدّث الطلبات وحدها كل ساعة
            تقريبًا. لا تشارك الرابط مع أحد.
          </p>
          {formula ? (
            <div className="auto-row">
              <input className="ops-input" dir="ltr" readOnly value={formula} />
              <button
                type="button"
                className="ops-btn"
                onClick={() =>
                  void navigator.clipboard
                    ?.writeText(formula)
                    .then(() => toast("تم النسخ"))
                }
              >
                <Copy size={16} /> نسخ
              </button>
              <button
                type="button"
                className="ops-btn plain danger-text"
                onClick={() => {
                  if (
                    window.confirm(
                      "إيقاف الرابط الحالي؟ سيتوقف الجدول عن التحديث."
                    )
                  )
                    void save({ sheetsKey: "" }, "تم إيقاف الرابط");
                }}
              >
                إيقاف
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="ops-btn tinted"
              disabled={busy === "sheetsKey"}
              onClick={() => void save({ sheetsKey: true }, "تم إنشاء الرابط")}
            >
              إنشاء رابط Google Sheets
            </button>
          )}
        </div>
      </div>

      <p className="auto-foot">
        مزامنة حالات الشحن كل ساعة: أضف في GitHub ← Settings ← Secrets السرّين
        SITE_URL وCRON_SECRET (نفس قيمة Vercel)، فيعمل الملف jobs.yml وحده
        مجانًا.
      </p>
    </section>
  );
}
