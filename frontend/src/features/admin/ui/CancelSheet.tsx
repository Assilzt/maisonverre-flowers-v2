import { useEffect, useState } from "react";
import { CANCEL_REASONS, type CancelReason } from "@shared/order-flow";
import type { DashboardContext } from "../useDashboard";
import { askCancel, useUi } from "./store";

/** Asks why before cancelling; the same sheet for one order or many. */
export function CancelSheet({ context: c }: { context: DashboardContext }) {
  const { cancelling } = useUi();
  const [reason, setReason] = useState<CancelReason>("refused");
  useEffect(() => {
    if (!cancelling) return;
    setReason("refused");
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        askCancel(null);
      }
    };
    window.addEventListener("keydown", escape, true);
    return () => window.removeEventListener("keydown", escape, true);
  }, [cancelling]);
  if (!cancelling) return null;
  const many = cancelling.length > 1;
  const name = cancelling[0].full_name?.trim() || "عميل بدون اسم";
  return (
    <div className="ops cancel-backdrop" onClick={() => askCancel(null)}>
      <section
        className="cancel-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cancel-title"
        onClick={event => event.stopPropagation()}
      >
        <h2 id="cancel-title">
          {many ? `إلغاء ${cancelling.length} طلبات` : "إلغاء طلب " + name}
        </h2>
        <p>اختر السبب. يمكنك التراجع خلال ثوانٍ بعد الإلغاء.</p>
        <div
          className="cancel-reasons"
          role="radiogroup"
          aria-label="سبب الإلغاء"
        >
          {CANCEL_REASONS.map(([id, label]) => (
            <label key={id} className={reason === id ? "is-on" : ""}>
              <input
                type="radio"
                name="cancel-reason"
                checked={reason === id}
                onChange={() => setReason(id)}
              />
              {label}
            </label>
          ))}
        </div>
        <div className="cancel-actions">
          <button
            type="button"
            className="ops-btn"
            onClick={() => askCancel(null)}
          >
            رجوع
          </button>
          <button
            type="button"
            className="ops-btn danger-solid"
            disabled={c.contactBusy || c.bulkBusy}
            onClick={async () => {
              const list = cancelling;
              askCancel(null);
              await c.cancelOrders(list, reason);
            }}
          >
            {many ? "إلغاء الطلبات" : "إلغاء الطلب"}
          </button>
        </div>
      </section>
    </div>
  );
}
