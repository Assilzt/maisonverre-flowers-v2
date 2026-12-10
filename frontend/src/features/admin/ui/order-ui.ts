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
  const wa = (text: string) =>
    intl ? `https://wa.me/${intl}?text=${encodeURIComponent(text)}` : "";
  const name = order.full_name?.trim() || "";
  const total = (order.price + (order.delivery_fee || 0)).toLocaleString(
    "en-US"
  );
  const product = order.order_snapshot?.name || "طلبيتك";
  const wilaya = (order.wilaya || "").replace(/^\s*\d+\s*-\s*/, "");
  return {
    call: "tel:" + order.phone,
    whatsapp: intl ? "https://wa.me/" + intl : "",
    // Ready messages in Darija; the customer's details are filled in.
    whatsappConfirm: wa(
      `السلام عليكم ${name} 🌸\nوصلتنا طلبيتك: ${product} ×${order.quantity || 1}\nالمجموع: ${total} دج (الدفع عند الاستلام)${wilaya ? `\nالتوصيل إلى: ${wilaya}` : ""}\nنأكدولك الطلب؟ ردّ بـ "نعم" ونبعثوهالك.`
    ),
    whatsappShipped: wa(
      `السلام عليكم ${name} 🚚\nطلبيتك راهي في الطريق${order.ecotrack_tracking ? `\nرقم التتبع: ${order.ecotrack_tracking}` : ""}\nحضّر ${total} دج للدفع عند الاستلام. شكرًا على ثقتك!`
    ),
    sms: `sms:${order.phone}?body=${encodeURIComponent(customerSmsMessage)}`,
  };
}

export function copyPhone(order: Order) {
  void navigator.clipboard
    ?.writeText(order.phone)
    .then(() => toast("تم نسخ الرقم"));
}
