import "@/styles/ops.css";
import { useEffect, useRef, useState } from "react";
import { askCancel } from "../ui/store";
import { canDo } from "@shared/order-flow";
import {
  ChevronLeft,
  ChevronRight,
  FileDown,
  Menu as MenuIcon,
  PackageSearch,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import type { DashboardContext } from "../useDashboard";
import type { OrderSection } from "../model/sections";
import { shippingStatus } from "@shared/shipping-status";
import { canConfirmOrder } from "../ui/order-ui";
import { OrderRow } from "./OrderRow";
import { ReportsScreen } from "./ReportsScreen";
import { AiStudio } from "./AiStudio";
import { Menu, MenuItem, MenuLabel, MenuSeparator } from "../ui/Menu";

const PAGE_SIZE = 50;

const TITLES: Partial<Record<OrderSection, [string, string]>> = {
  orders: ["الطلبات", "كل الطلبات غير المحذوفة"],
  confirmation: ["التأكيد", "اتصل بالعميل ثم أكّد الطلب أو ارفضه"],
  shipping: ["الشحن", "طلبات مؤكدة تنتظر الرفع لشركة التوصيل"],
  tracking: ["التتبع", "شحنات مرفوعة وآخر حالة من شركة التوصيل"],
  incomplete: ["تحتاج متابعة", "طلبات لم يرد أصحابها أو لم تكتمل"],
  completed: ["تم التسليم", "أرشيف الطلبات المسلّمة"],
  returns: ["المرتجعات", "شحنات مرتجعة تحتاج قرارًا"],
  trash: ["المحذوفات", "طلبات محذوفة مؤقتًا ويمكن استرجاعها"],
  analytics: ["التقارير", "أرقام المتجر وحاسبة الربح"],
  ai: ["الذكاء الاصطناعي", "تحليل الزبائن، نصوص، صور وصوت"],
};

const PERIODS = [
  ["all", "كل الفترات"],
  ["today", "اليوم"],
  ["yesterday", "أمس"],
  ["7d", "آخر 7 أيام"],
  ["30d", "آخر 30 يومًا"],
  ["this_month", "هذا الشهر"],
  ["last_month", "الشهر السابق"],
  ["custom", "فترة مخصصة"],
] as const;

export function OrdersScreen({ context: c }: { context: DashboardContext }) {
  // iOS-style edit mode: selection circles appear only after tapping "تحديد".
  const [selecting, setSelecting] = useState(false);
  const selectMode = selecting || c.selectedIds.length > 0;
  const stopSelecting = () => {
    setSelecting(false);
    c.setSelectedIds([]);
  };
  // Keyboard: / search · J/K move · Enter open · C confirm · Esc leave select.
  const [focused, setFocused] = useState(-1);
  const search = useRef<HTMLInputElement>(null);
  const keys = useRef<(event: KeyboardEvent) => void>(() => {});
  keys.current = event => {
    const target = event.target as HTMLElement;
    if (
      c.activeOrder ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)
    )
      return;
    const list = c.visibleOrders;
    const key = event.key.toLowerCase();
    if (key === "/") {
      event.preventDefault();
      search.current?.focus();
    } else if (key === "j" || key === "arrowdown") {
      event.preventDefault();
      setFocused(i => Math.min(list.length - 1, i + 1));
    } else if (key === "k" || key === "arrowup") {
      event.preventDefault();
      setFocused(i => Math.max(0, i - 1));
    } else if (key === "enter" && list[focused]) {
      c.openOrder(list[focused]);
    } else if (
      key === "c" &&
      list[focused] &&
      canDo(list[focused], "confirm")
    ) {
      void c.recordContact(list[focused], "confirmed");
    } else if (key === "escape") stopSelecting();
  };
  useEffect(() => {
    const listener = (event: KeyboardEvent) => keys.current(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
  const [title, description] = TITLES[c.section] || [
    c.sectionTitle,
    c.sectionDescription,
  ];
  const showStages =
    c.availableStages.length > 0 &&
    ["orders", "tracking", "completed", "returns"].includes(c.section);
  const filterCount =
    (c.datePreset !== "all" ? 1 : 0) +
    (c.shippingStage ? 1 : 0) +
    (c.productFilter ? 1 : 0);
  const filtered = Boolean(c.query.trim()) || filterCount > 0;
  const clearFilters = () => {
    c.setQuery("");
    c.setDatePreset("all");
    c.setDateFrom("");
    c.setDateTo("");
    c.setShippingStage("");
    c.setProductFilter("");
  };
  const rows = c.visibleOrders;
  const pages = Math.max(1, Math.ceil(c.totalRows / PAGE_SIZE));
  const first = c.totalRows ? (c.ordersPage - 1) * PAGE_SIZE + 1 : 0;
  const last = Math.min(c.ordersPage * PAGE_SIZE, c.totalRows);
  const selectedOrders = c.orders.filter(o => c.selectedIds.includes(o.id));
  const shipReady = c.orders.filter(
    o => o.status === "confirmed" && !o.ecotrack_tracking
  ).length;

  return (
    <div className="ops">
      <header className="ops-header">
        <div className="ops-header-title">
          <button
            type="button"
            className="ops-btn round ops-menu-button"
            onClick={() => c.setDrawerOpen(true)}
            aria-label="فتح القائمة"
          >
            <MenuIcon size={18} />
          </button>
          <div>
            <h1>{title}</h1>
            <p>{description}</p>
          </div>
        </div>
        <div className="ops-header-actions">
          <button
            type="button"
            className="ops-btn round"
            onClick={() => void c.loadOrders()}
            aria-label="تحديث الطلبات"
            title="تحديث"
          >
            <RefreshCw size={18} className={c.loading ? "ops-spin" : ""} />
          </button>
        </div>
      </header>

      {c.section === "ai" ? (
        <AiStudio />
      ) : c.section === "analytics" ? (
        <>
          <div className="ops-toolbar">
            <ReportFilters context={c} />
          </div>
          <ReportsScreen context={c} />
        </>
      ) : (
        <>
          <div className="ops-toolbar">
            <label className="ops-search">
              <Search size={17} />
              <input
                ref={search}
                className="ops-input"
                type="search"
                value={c.query}
                onChange={e => c.setQuery(e.target.value)}
                placeholder="بحث بالاسم، الهاتف، الولاية أو رقم التتبع"
                aria-label="البحث في الطلبات"
              />
            </label>
            <Menu
              className={"ops-btn" + (filterCount ? " tinted" : "")}
              icon={<SlidersHorizontal size={16} />}
              label={filterCount ? `فلترة · ${filterCount}` : "فلترة"}
            >
              {c.availableProducts.length > 1 && (
                <>
                  <MenuLabel>المنتج</MenuLabel>
                  <MenuItem
                    checked={!c.productFilter}
                    onClick={() => c.setProductFilter("")}
                  >
                    كل المنتجات
                  </MenuItem>
                  {c.availableProducts.map(item => (
                    <MenuItem
                      key={item.slug}
                      checked={c.productFilter === item.slug}
                      onClick={() => c.setProductFilter(item.slug)}
                    >
                      {item.name || item.slug}
                    </MenuItem>
                  ))}
                  <MenuSeparator />
                </>
              )}
              <MenuLabel>الفترة</MenuLabel>
              {PERIODS.map(([value, label]) => (
                <MenuItem
                  key={value}
                  checked={c.datePreset === value}
                  onClick={() => c.setDatePreset(value)}
                >
                  {label}
                </MenuItem>
              ))}
              {showStages && (
                <>
                  <MenuSeparator />
                  <MenuLabel>مرحلة الشحن</MenuLabel>
                  <MenuItem
                    checked={!c.shippingStage}
                    onClick={() => c.setShippingStage("")}
                  >
                    كل المراحل
                  </MenuItem>
                  {c.availableStages.map(stage => (
                    <MenuItem
                      key={stage}
                      checked={c.shippingStage === stage}
                      onClick={() => c.setShippingStage(stage)}
                    >
                      {shippingStatus(stage).label}
                    </MenuItem>
                  ))}
                </>
              )}
            </Menu>
            {c.datePreset === "custom" && (
              <>
                <input
                  className="ops-input"
                  type="date"
                  value={c.dateFrom}
                  onChange={e => c.setDateFrom(e.target.value)}
                  aria-label="من تاريخ"
                />
                <input
                  className="ops-input"
                  type="date"
                  value={c.dateTo}
                  onChange={e => c.setDateTo(e.target.value)}
                  aria-label="إلى تاريخ"
                />
              </>
            )}
            {filtered && (
              <button
                type="button"
                className="ops-btn plain"
                onClick={clearFilters}
              >
                مسح
              </button>
            )}
            {c.section === "shipping" && shipReady > 0 && !selectMode && (
              <button
                type="button"
                className="ops-btn primary"
                disabled={c.loading}
                onClick={() => {
                  if (
                    window.confirm(`رفع ${shipReady} طلب مؤكد لشركة التوصيل؟`)
                  )
                    void c.shipAll();
                }}
              >
                <Truck size={17} />
                رفع الكل ({shipReady})
              </button>
            )}
            <span className="ops-result-count num">
              {c.totalRows.toLocaleString("en-US")} طلب
            </span>
            {rows.length > 0 && (
              <button
                type="button"
                className="ops-btn plain"
                onClick={() =>
                  selectMode ? stopSelecting() : setSelecting(true)
                }
              >
                {selectMode ? "تم" : "تحديد"}
              </button>
            )}
          </div>

          {c.section === "trash" && (
            <p className="ops-note">
              افتح الطلب لاسترجاعه، أو اضغط «تحديد» لعدة طلبات.
            </p>
          )}

          {c.error && (
            <div className="ops-banner" role="alert">
              <span>{c.error}</span>
              <button
                type="button"
                className="ops-btn small round"
                aria-label="إغلاق التنبيه"
                onClick={() => c.setError("")}
              >
                <X size={16} />
              </button>
            </div>
          )}

          <section
            className="ops-list"
            aria-label="قائمة الطلبات"
            aria-busy={c.loading}
          >
            {c.loading && rows.length > 0 && <div className="ops-progress" />}
            {selectMode && rows.length > 0 && (
              <label className="ops-list-head">
                <input
                  type="checkbox"
                  className="ops-check"
                  checked={c.allVisibleSelected}
                  onChange={c.toggleSelectAll}
                  aria-label="تحديد كل طلبات الصفحة"
                />
                تحديد الكل
              </label>
            )}
            {c.loading && rows.length === 0 ? (
              Array.from({ length: 6 }, (_, i) => (
                <div className="ops-skeleton-row" key={i} aria-hidden="true">
                  <span className="ops-avatar" />
                  <span>
                    <span className="ops-skeleton" style={{ width: "55%" }} />
                    <span
                      className="ops-skeleton"
                      style={{ width: "80%", marginTop: 8 }}
                    />
                  </span>
                  <span className="ops-skeleton" />
                </div>
              ))
            ) : rows.length ? (
              rows.map((order, index) => (
                <OrderRow
                  key={order.id}
                  order={order}
                  context={c}
                  selecting={selectMode}
                  focused={index === focused}
                />
              ))
            ) : (
              <div className="ops-empty">
                <span className="ops-empty-icon">
                  <PackageSearch size={32} strokeWidth={1.6} />
                </span>
                <h2>{filtered ? "لا توجد نتائج" : "لا توجد طلبات هنا"}</h2>
                <p>
                  {filtered
                    ? "جرّب كلمة بحث أخرى أو فترة أوسع."
                    : "ستظهر الطلبات هنا عندما تصل إلى هذه المرحلة."}
                </p>
                {filtered && (
                  <button
                    type="button"
                    className="ops-btn tinted"
                    onClick={clearFilters}
                  >
                    مسح البحث والفلاتر
                  </button>
                )}
              </div>
            )}
          </section>

          {c.selectedIds.length > 0 && (
            <div className="ops-bulk" role="region" aria-label="إجراءات المحدد">
              <strong className="num">{c.selectedIds.length} محدد</strong>
              {c.section === "trash" ? (
                <button
                  type="button"
                  className="ops-btn small primary"
                  disabled={c.bulkBusy}
                  onClick={() => void c.bulkUpdate(null, "restore")}
                >
                  استرجاع
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="ops-btn small primary"
                    disabled={
                      c.bulkBusy ||
                      !selectedOrders.length ||
                      !selectedOrders.every(canConfirmOrder)
                    }
                    title="متاح عندما تكون كل الطلبات المحددة قابلة للتأكيد"
                    onClick={() => void c.bulkUpdate("confirmed")}
                  >
                    تأكيد
                  </button>
                  <button
                    type="button"
                    className="ops-btn small"
                    disabled={c.bulkBusy}
                    onClick={c.exportSelectedOrdersPdf}
                  >
                    <FileDown size={16} />
                    PDF
                  </button>
                  <button
                    type="button"
                    className="ops-btn small"
                    disabled={c.bulkBusy}
                    onClick={() => askCancel(selectedOrders)}
                  >
                    إلغاء الطلبات
                  </button>
                  <button
                    type="button"
                    className="ops-btn small round danger"
                    aria-label="حذف المحدد"
                    title="حذف"
                    disabled={c.bulkBusy}
                    onClick={() => {
                      if (window.confirm("نقل الطلبات المحددة إلى المحذوفات؟"))
                        void c.bulkUpdate(null, "trash");
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                </>
              )}
              <button
                type="button"
                className="ops-btn small round"
                aria-label="إلغاء التحديد"
                onClick={stopSelecting}
              >
                <X size={16} />
              </button>
            </div>
          )}

          {c.totalRows > PAGE_SIZE && (
            <footer className="ops-pager">
              <span className="num">
                {first}–{last} من {c.totalRows.toLocaleString("en-US")}
              </span>
              <div>
                <button
                  type="button"
                  className="ops-btn small tinted"
                  disabled={c.loading || c.ordersPage <= 1}
                  onClick={() => c.setOrdersPage(page => page - 1)}
                >
                  <ChevronRight size={15} />
                  السابق
                </button>
                <button
                  type="button"
                  className="ops-btn small tinted"
                  disabled={c.loading || c.ordersPage >= pages}
                  onClick={() => c.setOrdersPage(page => page + 1)}
                >
                  التالي
                  <ChevronLeft size={15} />
                </button>
              </div>
            </footer>
          )}
        </>
      )}
    </div>
  );
}

/** Period and product for the reports; same choices as the orders filter. */
function ReportFilters({ context: c }: { context: DashboardContext }) {
  const products = [
    { slug: "", name: "كل المنتجات" },
    ...c.availableProducts.map(p => ({ slug: p.slug, name: p.name || p.slug })),
  ];
  return (
    <>
      <Menu
        className="ops-btn"
        label={
          PERIODS.find(([value]) => value === c.datePreset)?.[1] || "الفترة"
        }
      >
        {PERIODS.map(([value, label]) => (
          <MenuItem
            key={value}
            checked={c.datePreset === value}
            onClick={() => c.setDatePreset(value)}
          >
            {label}
          </MenuItem>
        ))}
      </Menu>
      {c.datePreset === "custom" && (
        <>
          <input
            className="ops-input"
            type="date"
            value={c.dateFrom}
            onChange={e => c.setDateFrom(e.target.value)}
            aria-label="من تاريخ"
          />
          <input
            className="ops-input"
            type="date"
            value={c.dateTo}
            onChange={e => c.setDateTo(e.target.value)}
            aria-label="إلى تاريخ"
          />
        </>
      )}
      {products.length > 2 && (
        <Menu
          className="ops-btn"
          label={
            products.find(p => p.slug === c.productFilter)?.name || "المنتج"
          }
        >
          {products.map(p => (
            <MenuItem
              key={p.slug}
              checked={c.productFilter === p.slug}
              onClick={() => c.setProductFilter(p.slug)}
            >
              {p.name}
            </MenuItem>
          ))}
        </Menu>
      )}
    </>
  );
}
