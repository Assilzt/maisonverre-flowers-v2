import type { Order } from "@shared/orders";
import { internationalPhone } from "@shared/phone";
import { customerSmsMessage } from "../presentation";
import { toast } from "./store";

export function canConfirmOrder(order: Order) {
  return (
    !order.ecotrack_tracking &&
    ["abandoned", "complete", "not_responding"].includes(order.status) &&
    /^(0[567]\d{8}|\+213[567]\d{8})$/.test(order.phone.trim())
  );
}

/** Ways to reach a customer, shared by the order row and the order panel. */
export function contactLinks(order: Order) {
  const intl = internationalPhone(order.phone);
  return {
    call: "tel:" + order.phone,
    whatsapp: intl ? "https://wa.me/" + intl : "",
    sms: `sms:${order.phone}?body=${encodeURIComponent(customerSmsMessage)}`,
  };
}

export function copyPhone(order: Order) {
  void navigator.clipboard
    ?.writeText(order.phone)
    .then(() => toast("تم نسخ الرقم"));
}

/** One wording for every action that cancels an order. */
export function confirmCancel(label: string) {
  return window.confirm(`${label}: سيُلغى الطلب. متابعة؟`);
}
