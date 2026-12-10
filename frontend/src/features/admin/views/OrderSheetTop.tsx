import type { ReactNode } from "react";
import {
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
import { contactLinks, copyPhone } from "../ui/order-ui";
import { orderStatusView, timeAgo } from "./OrderRow";
import { askCancel } from "../ui/store";

const STEPS = ["جديد", "مؤكد", "مشحون", "مسلّم"];

const CONTACT: Array<[FlowAction, string, ReactNode, boolean]> = [
  ["no_answer", "لم يرد", <PhoneMissed size={17} />, false],
  ["busy", "مشغول", <PhoneOff size={17} />, false],
  ["call_later", "اتصل لاحقًا", <Clock size={17} />, false],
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
  const contact = (result: string) => void c.recordContact(order, result);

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
              <>
                <MenuItem
                  icon={<MessageCircle size={17} />}
                  href={links.whatsappConfirm}
                  external
                >
                  واتساب: رسالة التأكيد
                </MenuItem>
                {order.ecotrack_tracking && (
                  <MenuItem
                    icon={<Truck size={17} />}
                    href={links.whatsappShipped}
                    external
                  >
                    واتساب: الطلب في الطريق
                  </MenuItem>
                )}
                <MenuItem
                  icon={<MessageCircle size={17} />}
                  href={links.whatsapp}
                  external
                >
                  واتساب بدون رسالة
                </MenuItem>
              </>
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
              onClick={() => contact("confirmed")}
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
                      if (danger) askCancel([order]);
                      else contact(action);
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
                onClick={() => askCancel([order])}
              >
                إلغاء الطلب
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
                  onClick={() => askCancel([order])}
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
