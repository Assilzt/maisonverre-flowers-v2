import { useState } from "react";
import { Copy, Loader2, Sparkles } from "lucide-react";
import { api } from "@/services/api";
import { toast } from "./store";

/** One button that asks Gemini (free tier) and shows the answer to copy. */
export function AiHelper({
  task,
  label,
  input,
}: {
  task: "captions" | "summary";
  label: string;
  input: () => string;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const data = await api<{ text: string }>(
        "/api/orders",
        { resource: "ai", task, input: input() },
        "PATCH"
      );
      setText(data.text);
    } catch (e) {
      toast(e instanceof Error ? e.message : "تعذر التوليد", { tone: "error" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="ops ai-helper">
      <button
        type="button"
        className="ops-btn tinted"
        disabled={busy}
        onClick={() => void run()}
      >
        {busy ? (
          <Loader2 size={16} className="ops-spin" />
        ) : (
          <Sparkles size={16} />
        )}
        {label}
      </button>
      {text && (
        <div className="ai-result">
          <p>{text}</p>
          <button
            type="button"
            className="ops-btn small"
            onClick={() =>
              void navigator.clipboard
                ?.writeText(text)
                .then(() => toast("تم النسخ"))
            }
          >
            <Copy size={14} /> نسخ
          </button>
        </div>
      )}
    </div>
  );
}
