import type { ReactNode } from "react";
import {
  Ban,
  Check,
  Clock,
  Copy,
  MessageCircle,
  MessageSquare,
  Phone,
  PhoneMissed,
  PhoneOff,
  RotateCcw,
  Truck,
  X,
} from "lucide-react";
import type { Order } from "@shared/orders";
import {
  allowedActions,
  orderStage,
  type FlowAction,
} from "@shared/order-flow";
import type { DashboardContext } from "../useDashboard";
import { Menu, MenuItem } from "../ui/Menu";
import { confirmCancel, contactLinks, copyPhone } from "../ui/order-ui";
import { orderStatusView, timeAgo } from "./OrderRow";
import { canDo } from "@shared/order-flow";
import { setCallMode, toast, useUi } from "../ui/store";

const STEPS = ["جديد", "مؤكد", "مشحون", "مسلّم"];

const CONTACT: Array<[FlowAction, string, ReactNode, boolean]> = [
  ["no_answer", "لم يرد", <PhoneMissed size={17} />, false],
  ["busy", "مشغول", <PhoneOff size={17} />, false],
  ["call_later", "اتصل لاحقًا", <Clock size={17} />, false],
  ["wrong_number", "رقم خاطئ", <Ban size={17} />, true],
];

/** Header, progress and the next allowed step of an order. */
export function OrderSheetTop({
  order,
  context: c,
  onShip,
}: {
  order: Order;
  context: DashboardContext;
  onShip: () => void;
}) {
  const status = orderStatusView(order);
  const stage = orderStage(order);
  const actions = allowedActions(order);
  const name = order.full_name?.trim() || "عميل بدون اسم";
  const links = contactLinks(order);
  const busy = c.contactBusy || c.loading;
  // Call mode: after each call result, open the next order to call.
  const { callMode } = useUi();
  const waiting = c.orders.filter(
    item => item.id !== order.id && canDo(item, "refused")
  );
  const next = () => {
    if (!callMode) return;
    const following =
      waiting.find(item => item.status === "complete") || waiting[0];
    if (following) c.openOrder(following);
    else {
      setCallMode(false);
      c.closeOrder();
      toast("انتهت كل الطلبات التي تحتاج اتصالًا");
    }
  };
  const contact = async (result: string) => {
    if (await c.recordContact(order, result)) next();
  };

  return (
    <>
      <section className={"sheet-hero tone-" + status.tone}>
        <span className="sheet-avatar" aria-hidden="true">
          {name.slice(0, 1)}
        </span>
        <h2>{name}</h2>
        <span className={"ops-badge " + status.tone}>{status.label}</span>
        <p className="sheet-sub num">
          {(order.price + (order.delivery_fee || 0)).toLocaleString("en-US")} دج
          · {timeAgo(order.created_at)} · {order.lead_id}
        </p>
        <div className="sheet-contact">
          <a className="ops-btn primary sheet-call" href={links.call}>
            <Phone size={18} />
            اتصال بـ <span className="num">{order.phone}</span>
          </a>
          <Menu className="ops-btn tinted" label="تواصل" align="end">
            {links.whatsapp && (
              <MenuItem
                icon={<MessageCircle size={17} />}
                href={links.whatsapp}
                external
              >
                واتساب
              </MenuItem>
            )}
            <MenuItem icon={<MessageSquare size={17} />} href={links.sms}>
              رسالة SMS
            </MenuItem>
            <MenuItem
              icon={<Copy size={17} />}
              onClick={() => copyPhone(order)}
            >
              نسخ الرقم
            </MenuItem>
          </Menu>
        </div>
      </section>

      <ol
        className={"sheet-steps" + (stage.ended ? " ended" : "")}
        aria-label="مراحل الطلب"
      >
        {STEPS.map((label, index) => (
          <li
            key={label}
            className={
              index < stage.step
                ? "done"
                : index === stage.step
                  ? "current"
                  : ""
            }
          >
            <span>{index < stage.step ? <Check size={13} /> : index + 1}</span>
            {index === stage.step && stage.ended
              ? stage.ended === "cancelled"
                ? "ملغى"
                : "مرتجع"
              : label}
          </li>
        ))}
      </ol>

      {callMode && (
        <div className="sheet-callmode">
          <span>وضع الاتصال · متبقٍ {waiting.length}</span>
          <button type="button" onClick={() => setCallMode(false)}>
            إنهاء
          </button>
        </div>
      )}
      <section className="sheet-next">
        <h3>الخطوة التالية</h3>
        {actions.includes("refused") && (
          <>
            <p className="sheet-hint num">
              محاولات الاتصال: {order.contact_attempts || 0}
              {!actions.includes("confirm") &&
                " · أكمل رقم الهاتف من «تعديل البيانات» قبل التأكيد"}
            </p>
            <button
              type="button"
              className="ops-btn primary sheet-main"
              disabled={busy || !actions.includes("confirm")}
              onClick={() => void contact("confirmed")}
            >
              <Check size={18} />
              تأكيد الطلب
            </button>
            <div className="sheet-choices">
              <Menu className="ops-btn" label="نتيجة الاتصال" up>
                {CONTACT.map(([action, label, icon, danger]) => (
                  <MenuItem
                    key={action}
                    icon={icon}
                    danger={danger}
                    disabled={busy}
                    onClick={() => {
                      if (danger && !confirmCancel(label)) return;
                      void contact(action);
                    }}
                  >
                    {label}
                  </MenuItem>
                ))}
              </Menu>
              <button
                type="button"
                className="ops-btn plain danger-text"
                disabled={busy}
                onClick={() => {
                  if (confirmCancel("رفض الطلب")) void contact("refused");
                }}
              >
                رفض الطلب
              </button>
            </div>
          </>
        )}
        {actions.includes("ship") && (
          <>
            <button
              type="button"
              className="ops-btn primary sheet-main"
              disabled={busy}
              onClick={onShip}
            >
              <Truck size={18} />
              تجهيز الشحن
            </button>
            <div className="sheet-choices">
              <Menu className="ops-btn" label="خيارات أخرى" up>
                <MenuItem
                  icon={<RotateCcw size={17} />}
                  disabled={busy}
                  onClick={() => void c.changeStatus(order, "complete")}
                >
                  إعادة للمراجعة
                </MenuItem>
                <MenuItem
                  icon={<X size={17} />}
                  danger
                  disabled={busy}
                  onClick={() => {
                    if (confirmCancel("إلغاء الطلب"))
                      void c.changeStatus(order, "cancelled");
                  }}
                >
                  إلغاء الطلب
                </MenuItem>
              </Menu>
            </div>
          </>
        )}
        {actions.includes("reopen") && (
          <button
            type="button"
            className="ops-btn tinted sheet-main"
            disabled={busy}
            onClick={() => void c.changeStatus(order, "complete")}
          >
            <RotateCcw size={18} />
            إعادة فتح الطلب
          </button>
        )}
        {!actions.length && (
          <p className="sheet-hint">
            {order.status === "delivered"
              ? "اكتمل الطلب وتم التسليم."
              : order.status === "returned"
                ? "رجعت الشحنة. يمكنك نقل الطلب إلى المحذوفات من «المزيد»."
                : order.status === "trashed"
                  ? "الطلب في المحذوفات. استرجعه من «المزيد»."
                  : order.ecotrack_tracking
                    ? "الشحنة عند شركة التوصيل؛ تابعها من تبويب «الشحنة»."
                    : "لا توجد خطوة متاحة حاليًا."}
          </p>
        )}
      </section>
    </>
  );
}
