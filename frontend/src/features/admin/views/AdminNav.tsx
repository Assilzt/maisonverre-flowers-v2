import { useState, type ComponentType, type ReactNode } from "react";
import {
  AlertTriangle,
  Archive,
  BarChart3,
  Sparkles,
  CheckCircle2,
  ChevronDown,
  Clock,
  Inbox,
  LogOut,
  MapPin,
  Package,
  Phone,
  RefreshCw,
  Settings,
  Trash2,
  Truck,
  Undo2,
} from "lucide-react";
import "@/styles/ops.css";
import { Menu, MenuItem, MenuSeparator } from "../ui/Menu";
import { BrandMark, useBrand } from "../ui/brand";
import type { DashboardContext } from "../useDashboard";
import type { OrderSection } from "../model/sections";

type Icon = ComponentType<{ size?: number; className?: string }>;
type Tone =
  "green" | "blue" | "orange" | "indigo" | "teal" | "red" | "gray" | "pink";

function Item({
  icon: Glyph,
  tone,
  label,
  count,
  current = false,
  onClick,
  href,
  disabled,
  spin,
}: {
  icon: Icon;
  tone: Tone;
  label: string;
  count?: ReactNode;
  current?: boolean;
  onClick?: () => void;
  href?: string;
  disabled?: boolean;
  spin?: boolean;
}) {
  const body = (
    <>
      <span className={"ios-icon " + tone}>
        <Glyph size={16} className={spin ? "ops-spin" : undefined} />
      </span>
      {label}
      {count !== undefined && (
        <span className="ios-item-count num">{count}</span>
      )}
    </>
  );
  return href ? (
    <a className="ios-item" href={href} aria-current={current}>
      {body}
    </a>
  ) : (
    <button
      type="button"
      className="ios-item"
      aria-current={current}
      onClick={onClick}
      disabled={disabled}
    >
      {body}
    </button>
  );
}

/** One navigation for the desktop sidebar and the phone menu. */
export function AdminNav({ context: c }: { context: DashboardContext }) {
  const onOperations = window.location.pathname === "/admin/operations";
  const open = (section: OrderSection) => {
    if (onOperations) window.location.assign("/admin?tab=" + section);
    else c.goToSection(section);
  };
  const inArchive = ["completed", "returns", "trash"].includes(c.section);
  const [archiveOpen, setArchiveOpen] = useState(inArchive);
  const [ordersOpen, setOrdersOpen] = useState(true);
  const brand = useBrand();
  const queue = (
    section: OrderSection,
    label: string,
    icon: Icon,
    tone: Tone,
    count?: number
  ) => (
    <Item
      key={section}
      icon={icon}
      tone={tone}
      label={label}
      count={count}
      current={!onOperations && c.section === section}
      onClick={() => open(section)}
    />
  );
  const fold = (open: boolean) => (
    <ChevronDown size={16} className={"ios-fold" + (open ? " open" : "")} />
  );
  return (
    <nav className="ios-nav" aria-label="لوحة التحكم">
      <div className="ios-brand">
        <BrandMark />
        <div>
          <strong>{brand.name}</strong>
          <span>لوحة التحكم</span>
        </div>
      </div>

      <div className="ios-group">
        <Item
          icon={Inbox}
          tone="blue"
          label="الطلبات"
          count={fold(ordersOpen)}
          onClick={() => setOrdersOpen(value => !value)}
        />
        {ordersOpen && (
          <div className="ios-sub">
            {queue("orders", "كل الطلبات", Inbox, "blue", c.totalOrderCount)}
            {queue(
              "confirmation",
              "التأكيد",
              Phone,
              "green",
              c.confirmationQueueCount
            )}
            {queue("shipping", "الشحن", Truck, "orange", c.shippingQueueCount)}
            {queue(
              "tracking",
              "التتبع",
              MapPin,
              "indigo",
              c.trackingQueueCount
            )}
            {queue(
              "incomplete",
              "تحتاج متابعة",
              Clock,
              "pink",
              c.followUpCount
            )}
            <Item
              icon={Archive}
              tone="gray"
              label="الأرشيف"
              count={fold(archiveOpen)}
              current={inArchive && !archiveOpen}
              onClick={() => setArchiveOpen(value => !value)}
            />
            {archiveOpen && (
              <div className="ios-sub">
                {queue(
                  "completed",
                  "تم التسليم",
                  CheckCircle2,
                  "teal",
                  c.counts.delivered || 0
                )}
                {queue(
                  "returns",
                  "المرتجعات",
                  Undo2,
                  "red",
                  c.counts.returned || 0
                )}
                {queue(
                  "trash",
                  "المحذوفات",
                  Trash2,
                  "gray",
                  c.counts.trashed || 0
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="ios-group">
        {queue("analytics", "التقارير", BarChart3, "indigo")}
        {queue("ai", "الذكاء الاصطناعي", Sparkles, "pink")}
      </div>

      <div className="ios-nav-foot">
        <Menu
          className="ios-item"
          up
          caret={false}
          icon={
            <span className="ios-icon gray">
              <Settings size={16} />
            </span>
          }
          label="الإعدادات والأدوات"
        >
          <MenuItem
            icon={<Settings size={17} />}
            onClick={() => {
              c.setSettingsOpen(true);
              c.setDrawerOpen(false);
            }}
          >
            الإعدادات
          </MenuItem>
          <MenuItem
            icon={
              <RefreshCw size={17} className={c.syncing ? "ops-spin" : ""} />
            }
            disabled={c.syncing}
            onClick={() => {
              void c.syncStatuses();
              c.setDrawerOpen(false);
            }}
          >
            مزامنة حالات الشحن
          </MenuItem>
          <MenuItem icon={<Package size={17} />} href="/admin/products">
            المنتجات وصفحات الهبوط
          </MenuItem>
          <MenuItem icon={<AlertTriangle size={17} />} href="/admin/operations">
            المهام والأخطاء
          </MenuItem>
          <MenuSeparator />
          <MenuItem
            icon={<LogOut size={17} />}
            danger
            onClick={() => {
              void fetch("/api/session", { method: "DELETE" });
              c.setPassword("");
            }}
          >
            خروج
          </MenuItem>
        </Menu>
      </div>

      <div className="ios-status">
        <i className={c.tokenConfigured ? "on" : ""} />
        {c.tokenConfigured
          ? "شركة التوصيل متصلة وجاهزة"
          : "شركة التوصيل تحتاج إعداد الرمز"}
      </div>
    </nav>
  );
}
