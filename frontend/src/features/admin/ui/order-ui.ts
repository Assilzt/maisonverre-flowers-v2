import type { Order } from "@shared/orders";
import { internationalPhone } from "@shared/phone";
import { canDo } from "@shared/order-flow";
import { customerSmsMessage } from "../presentation";
import { toast } from "./store";

/** Kept for callers; the rule itself lives in the shared order flow. */
export const canConfirmOrder = (order: Order) => canDo(order, "confirm");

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
