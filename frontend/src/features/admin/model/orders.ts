import { toast } from "../ui/store";
import {
  canDo,
  canTrash,
  cancelReasonLabel,
  type CancelReason,
} from "@shared/order-flow";
import type {
  OrderStatus,
  Order,
  OrderEvent,
  ShipmentUpdate,
} from "@shared/orders";
import type { DashboardState } from "./state";
import type { DashboardSession } from "./session";
import type { DashboardDerived } from "./derived";

export function createOrderActions(
  context: Pick<
    DashboardState & DashboardSession & DashboardDerived,
    | "setShipmentUpdates"
    | "setShipmentBusy"
    | "authHeaders"
    | "setOrders"
    | "setError"
    | "setActiveOrderId"
    | "setOrderEvents"
    | "setCommentDraft"
    | "setEditing"
    | "orders"
    | "setSection"
    | "setStatus"
    | "setContactBusy"
    | "commentDraft"
    | "setCommentBusy"
    | "visibleOrders"
    | "selectedIds"
    | "setSelectedIds"
    | "setBulkBusy"
  >
) {
  const {
    setShipmentUpdates,
    setShipmentBusy,
    authHeaders,
    setOrders,
    setError,
    setActiveOrderId,
    setOrderEvents,
    setCommentDraft,
    setEditing,
    orders,
    setContactBusy,
    commentDraft,
    setCommentBusy,
    visibleOrders,
    selectedIds,
    setSelectedIds,
    setBulkBusy,
  } = context;
  const loadShipmentDetails = async (order: Order) => {
    if (!order.ecotrack_tracking) {
      setShipmentUpdates([]);
      return;
    }
    setShipmentBusy(true);
    try {
      const response = await fetch(
        `/api/orders?resource=shipment&orderId=${order.id}`,
        { headers: authHeaders() }
      );
      const data = (await response.json().catch(() => ({}))) as {
        order?: Order;
        updates?: ShipmentUpdate[];
        error?: string;
      };
      if (!response.ok) throw new Error(data.error || "تعذر جلب تفاصيل الشحنة");
      if (data.order)
        setOrders(current =>
          current.map(item =>
            item.id === order.id ? (data.order as Order) : item
          )
        );
      setShipmentUpdates(data.updates || []);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "تعذر جلب تفاصيل الشحنة"
      );
    } finally {
      setShipmentBusy(false);
    }
  };
  const openOrder = (order: Order) => {
    setActiveOrderId(order.id);
    setOrderEvents([]);
    setShipmentUpdates([]);
    setCommentDraft("");
    void fetch(`/api/orders?resource=events&orderId=${order.id}`, {
      headers: authHeaders(),
    })
      .then(response =>
        response.ok ? response.json() : Promise.reject(new Error("events"))
      )
      .then((data: { events?: OrderEvent[] }) =>
        setOrderEvents(data.events || [])
      )
      .catch(() => setOrderEvents([]));
    if (order.ecotrack_tracking) void loadShipmentDetails(order);
  };
  const closeOrder = () => {
    setActiveOrderId(null);
    setEditing(null);
    setOrderEvents([]);
    setShipmentUpdates([]);
    setCommentDraft("");
  };
  const CONTACT_TEXT: Record<string, string> = {
    confirmed: "تم تأكيد الطلب",
    no_answer: "سُجّل: لم يرد",
    busy: "سُجّل: مشغول",
    call_later: "سُجّل: الاتصال لاحقًا",
    wrong_number: "أُلغي الطلب: رقم خاطئ",
    refused: "أُلغي الطلب: رفض العميل",
  };
  const recordContact = async (order: Order, result: string) => {
    setContactBusy(true);
    setError("");
    try {
      const response = await fetch("/api/orders", {
        method: "PATCH",
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ action: "contact", id: order.id, result }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(data.error || "تعذر تسجيل نتيجة الاتصال");
      setOrders(current =>
        current.map(item => (item.id === order.id ? data.order : item))
      );
      // Confirming or cancelling can be undone with one tap.
      const undoable = ["confirmed", "wrong_number", "refused"].includes(
        result
      );
      toast(CONTACT_TEXT[result] || "تم التسجيل", {
        tone: result === "confirmed" ? "success" : undoable ? "error" : "info",
        undo: undoable
          ? () => void changeStatus(data.order, "complete", true)
          : undefined,
      });
      const eventsResponse = await fetch(
        `/api/orders?resource=events&orderId=${order.id}`,
        { headers: authHeaders() }
      );
      const eventsData = await eventsResponse.json().catch(() => ({}));
      setOrderEvents(eventsData.events || []);
      return true;
    } catch (requestError) {
      const message =
        requestError instanceof Error
          ? requestError.message
          : "تعذر تسجيل نتيجة الاتصال";
      setError(message);
      toast(message, { tone: "error" });
      return false;
    } finally {
      setContactBusy(false);
    }
  };
  /** One step in the order flow: confirm, cancel, back to review, reopen. */
  const changeStatus = async (
    order: Order,
    status: "confirmed" | "complete",
    silent = false
  ): Promise<boolean> => {
    setContactBusy(true);
    setError("");
    try {
      const response = await fetch("/api/orders", {
        method: "PATCH",
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ id: order.id, status }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "تعذر تغيير حالة الطلب");
      setOrders(current =>
        current.map(item => (item.id === order.id ? data.order : item))
      );
      if (silent) toast("تم التراجع", { tone: "info" });
      else if (status === "complete")
        toast(
          order.status === "cancelled"
            ? "أُعيد فتح الطلب"
            : "أُعيد الطلب للمراجعة",
          { tone: "info" }
        );
      else toast("تم تأكيد الطلب");
      const eventsResponse = await fetch(
        `/api/orders?resource=events&orderId=${order.id}`,
        { headers: authHeaders() }
      );
      const eventsData = await eventsResponse.json().catch(() => ({}));
      setOrderEvents(eventsData.events || []);
      return true;
    } catch (requestError) {
      const message =
        requestError instanceof Error
          ? requestError.message
          : "تعذر تغيير حالة الطلب";
      setError(message);
      toast(message, { tone: "error" });
      return false;
    } finally {
      setContactBusy(false);
    }
  };
  const addOrderComment = async (order: Order) => {
    const note = commentDraft.trim();
    if (!note) return;
    setCommentBusy(true);
    setError("");
    try {
      const response = await fetch("/api/orders", {
        method: "PATCH",
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ action: "note", id: order.id, note }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        events?: OrderEvent[];
        error?: string;
      };
      if (!response.ok) throw new Error(data.error || "تعذر حفظ التعليق");
      setOrderEvents(data.events || []);
      setCommentDraft("");
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "تعذر حفظ التعليق"
      );
    } finally {
      setCommentBusy(false);
    }
  };
  const visibleIds = visibleOrders.map(order => order.id);
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every(id => selectedIds.includes(id));
  const toggleSelected = (id: number) =>
    setSelectedIds(current =>
      current.includes(id)
        ? current.filter(item => item !== id)
        : [...current, id]
    );
  const toggleSelectAll = () =>
    setSelectedIds(current =>
      allVisibleSelected
        ? current.filter(id => !visibleIds.includes(id))
        : [...new Set([...current, ...visibleIds])]
    );
  /** One PATCH to the orders API; returns the updated order or throws. */
  const patchOrder = async (body: Record<string, unknown>): Promise<Order> => {
    const response = await fetch("/api/orders", {
      method: "PATCH",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "تعذر تحديث الطلب");
    return data.order as Order;
  };
  const replaceOrders = (updated: Order[]) =>
    setOrders(current =>
      current.map(order => updated.find(item => item.id === order.id) || order)
    );
  /**
   * Runs one step on many orders, one after another, and keeps going when
   * one fails, so the screen never shows half-applied changes as an error.
   */
  const runMany = async (
    list: Order[],
    body: (order: Order) => Record<string, unknown>
  ) => {
    const done: Order[] = [];
    let failed = 0;
    for (const order of list) {
      try {
        done.push(await patchOrder(body(order)));
      } catch {
        failed++;
      }
    }
    replaceOrders(done);
    return { done, failed };
  };
  /** Puts cancelled orders back where they were (new, or confirmed). */
  const restore = async (before: Order[]) => {
    const { done } = await runMany(before, order => ({
      id: order.id,
      status: "complete",
    }));
    const reconfirm = before.filter(order => order.status === "confirmed");
    if (reconfirm.length)
      await runMany(reconfirm, order => ({
        id: order.id,
        status: "confirmed",
      }));
    toast(done.length > 1 ? `تم استرجاع ${done.length} طلبات` : "تم التراجع", {
      tone: "info",
    });
  };
  /** The single way to cancel: always with a reason, always undoable. */
  const cancelOrders = async (list: Order[], reason: CancelReason) => {
    const allowed = list.filter(order => canDo(order, "cancel"));
    if (!allowed.length) {
      toast("لا يمكن إلغاء طلب مرفوع لشركة التوصيل", { tone: "error" });
      return false;
    }
    setContactBusy(true);
    setBulkBusy(true);
    setError("");
    try {
      const { done, failed } = await runMany(allowed, order => ({
        id: order.id,
        status: "cancelled",
        reason,
      }));
      const skipped = list.length - allowed.length + failed;
      if (done.length)
        toast(
          (done.length > 1
            ? `أُلغي ${done.length} طلبات`
            : "أُلغي الطلب: " + cancelReasonLabel(reason)) +
            (skipped ? ` · تعذر ${skipped}` : ""),
          {
            tone: "error",
            undo: () =>
              void restore(
                allowed.filter(order => done.some(item => item.id === order.id))
              ),
          }
        );
      else toast("تعذر إلغاء الطلب", { tone: "error" });
      setSelectedIds([]);
      return done.length > 0;
    } finally {
      setContactBusy(false);
      setBulkBusy(false);
    }
  };
  const bulkUpdate = async (
    nextStatus: OrderStatus | null,
    action: "trash" | "restore" | null = null
  ) => {
    const list = orders.filter(order => selectedIds.includes(order.id));
    if (!list.length) return;
    // Only orders that can take this step are sent; the rest are counted.
    const allowed =
      nextStatus === "confirmed"
        ? list.filter(order => canDo(order, "confirm"))
        : action === "trash"
          ? list.filter(canTrash)
          : list;
    setBulkBusy(true);
    setError("");
    try {
      const { done, failed } = await runMany(allowed, order =>
        action ? { id: order.id, action } : { id: order.id, status: nextStatus }
      );
      const skipped = list.length - allowed.length + failed;
      const verb =
        action === "trash"
          ? "نُقل إلى المحذوفات"
          : action === "restore"
            ? "استُرجع"
            : "تم تأكيد";
      toast(
        `${verb} ${done.length} طلب` + (skipped ? ` · تعذر ${skipped}` : ""),
        { tone: skipped ? "info" : "success" }
      );
      setSelectedIds([]);
      setActiveOrderId(null);
    } finally {
      setBulkBusy(false);
    }
  };
  return {
    loadShipmentDetails,
    openOrder,
    closeOrder,
    recordContact,
    changeStatus,
    cancelOrders,
    addOrderComment,
    visibleIds,
    allVisibleSelected,
    toggleSelected,
    toggleSelectAll,
    bulkUpdate,
  };
}
export type OrderActions = ReturnType<typeof createOrderActions>;
