import { useEffect, useState } from "react";
import { api } from "@/services/api";
import { cancelReasonLabel } from "@shared/order-flow";
import type { DashboardContext } from "../useDashboard";

type Totals = Record<
  | "orders"
  | "confirmed"
  | "cancelled"
  | "waiting"
  | "shipped"
  | "delivered"
  | "returned"
  | "revenue"
  | "units"
  | "in_transit"
  | "basket",
  number
>;
type Report = {
  totals: Totals;
  byProduct: Array<{
    slug: string;
    name: string | null;
    orders: number;
    confirmed: number;
    delivered: number;
    returned: number;
    revenue: number;
  }>;
  byWilaya: Array<{
    name: string;
    orders: number;
    delivered: number;
    returned: number;
  }>;
  cancelReasons: Array<{ reason: string; count: number }>;
  daily: Array<{ day: string; orders: number; confirmed: number }>;
};
type Costs = {
  adSpend: number;
  unitCost: number;
  packCost: number;
  returnCost: number;
};

const money = (value: number) =>
  Math.round(value).toLocaleString("en-US") + " دج";
const pct = (part: number, whole: number) =>
  whole ? Math.round((part / whole) * 100) + "%" : "—";
const day = (d: Date) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
const COSTS_KEY = "report-costs";

/** Store report: counted on the server over all orders of the period. */
export function ReportsScreen({ context: c }: { context: DashboardContext }) {
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState("");
  const [costs, setCosts] = useState<Costs>(() => {
    try {
      return {
        ...blank,
        ...JSON.parse(localStorage.getItem(COSTS_KEY) || "{}"),
      };
    } catch {
      return blank;
    }
  });
  const from = c.dateRange ? day(c.dateRange.start) : "";
  const to = c.dateRange ? day(c.dateRange.end) : "";
  useEffect(() => {
    let live = true;
    setError("");
    const params = new URLSearchParams({
      resource: "report",
      product: c.productFilter,
      ...(from ? { from, to } : {}),
    });
    api<Report>("/api/orders?" + params)
      .then(data => live && setReport(data))
      .catch(
        e => live && setError(e instanceof Error ? e.message : "تعذر التحميل")
      );
    return () => {
      live = false;
    };
  }, [from, to, c.productFilter]);
  useEffect(
    () => localStorage.setItem(COSTS_KEY, JSON.stringify(costs)),
    [costs]
  );

  if (error) return <p className="ops-note">{error}</p>;
  if (!report) return <div className="ops-progress" />;
  const t = report.totals;
  const finished = t.delivered + t.returned;
  // Profit: product price of delivered orders minus every cost of the period.
  const goodsCost = t.units * costs.unitCost;
  const handling =
    t.delivered * costs.packCost +
    t.returned * (costs.packCost + costs.returnCost);
  const beforeAds = t.revenue - goodsCost - handling;
  const profit = beforeAds - costs.adSpend;
  const maxDaily = Math.max(1, ...report.daily.map(d => d.orders));
  const field = (key: keyof Costs, label: string) => (
    <label className="rep-field">
      {label}
      <input
        className="ops-input num"
        type="number"
        min={0}
        inputMode="numeric"
        value={costs[key] || ""}
        placeholder="0"
        onChange={e =>
          setCosts({
            ...costs,
            [key]: Math.max(0, Number(e.target.value) || 0),
          })
        }
      />
    </label>
  );
  return (
    <div className="rep">
      <div className="ops-stats">
        <Stat label="الطلبات" value={t.orders} />
        <Stat
          label="نسبة التأكيد"
          value={pct(t.confirmed, t.orders)}
          hint={`${t.confirmed} مؤكد · ${t.cancelled} ملغى`}
        />
        <Stat
          label="نسبة التسليم"
          value={pct(t.delivered, finished)}
          hint={`${t.delivered} مسلّم · ${t.returned} مرتجع`}
        />
        <Stat
          label="مبيعات مسلّمة"
          value={money(t.revenue)}
          hint={`${t.units} علبة`}
        />
        <Stat
          label="قيد التوصيل"
          value={money(t.in_transit)}
          hint="مبالغ لم تُحصّل بعد"
        />
        <Stat
          label="متوسط الطلب"
          value={money(t.basket)}
          hint={`${t.waiting} بانتظار الاتصال`}
        />
      </div>

      <section className="rep-card">
        <h2>حاسبة الربح</h2>
        <p className="rep-sub">
          أدخل تكاليف نفس الفترة. تُحفظ في هذا المتصفح فقط.
        </p>
        <div className="rep-fields">
          {field("adSpend", "مصاريف الإعلانات (دج)")}
          {field("unitCost", "تكلفة العلبة (دج)")}
          {field("packCost", "تغليف لكل طرد (دج)")}
          {field("returnCost", "تكلفة المرتجع (دج)")}
        </div>
        <dl className="rep-lines">
          <div>
            <dt>المبيعات المسلّمة</dt>
            <dd className="num">{money(t.revenue)}</dd>
          </div>
          <div>
            <dt>تكلفة السلع</dt>
            <dd className="num">− {money(goodsCost)}</dd>
          </div>
          <div>
            <dt>تغليف ومرتجعات</dt>
            <dd className="num">− {money(handling)}</dd>
          </div>
          <div>
            <dt>الإعلانات</dt>
            <dd className="num">− {money(costs.adSpend)}</dd>
          </div>
          <div className={"rep-total " + (profit >= 0 ? "up" : "down")}>
            <dt>صافي الربح</dt>
            <dd className="num">{money(profit)}</dd>
          </div>
        </dl>
        <div className="rep-kpis">
          <span>
            تكلفة الطلب:{" "}
            <b className="num">
              {t.orders ? money(costs.adSpend / t.orders) : "—"}
            </b>
          </span>
          <span>
            تكلفة التسليم:{" "}
            <b className="num">
              {t.delivered ? money(costs.adSpend / t.delivered) : "—"}
            </b>
          </span>
          <span>
            ربح الطرد المسلّم:{" "}
            <b className="num">
              {t.delivered ? money(profit / t.delivered) : "—"}
            </b>
          </span>
          <span title="أقصى ما يمكن دفعه للإعلان لكل طلب دون خسارة">
            أقصى تكلفة للطلب:{" "}
            <b className="num">
              {t.orders ? money(beforeAds / t.orders) : "—"}
            </b>
          </span>
        </div>
      </section>

      {report.daily.length > 1 && (
        <section className="rep-card">
          <h2>الطلبات يوميًا</h2>
          <div
            className="rep-bars"
            role="img"
            aria-label="عدد الطلبات والمؤكدة لكل يوم"
          >
            {report.daily.map(d => (
              <div
                key={d.day}
                title={`${d.day}: ${d.orders} طلب · ${d.confirmed} مؤكد`}
              >
                <span style={{ height: (d.orders / maxDaily) * 100 + "%" }}>
                  <i style={{ height: pct(d.confirmed, d.orders) }} />
                </span>
                <small className="num">{d.day.slice(8)}</small>
              </div>
            ))}
          </div>
          <p className="rep-sub">الجزء الداكن = الطلبات المؤكدة</p>
        </section>
      )}

      <div className="rep-grid">
        {report.byProduct.length > 0 && (
          <Table
            title="حسب المنتج"
            head={["المنتج", "طلبات", "تأكيد", "تسليم", "مبيعات"]}
            rows={report.byProduct.map(p => [
              p.name || p.slug,
              p.orders,
              pct(p.confirmed, p.orders),
              pct(p.delivered, p.delivered + p.returned),
              money(p.revenue),
            ])}
          />
        )}
        {report.byWilaya.length > 0 && (
          <Table
            title="أكثر الولايات طلبًا"
            head={["الولاية", "طلبات", "تسليم", "مرتجع"]}
            rows={report.byWilaya.map(w => [
              w.name,
              w.orders,
              pct(w.delivered, w.delivered + w.returned),
              w.returned,
            ])}
          />
        )}
        {report.cancelReasons.length > 0 && (
          <Table
            title="أسباب الإلغاء"
            head={["السبب", "العدد"]}
            rows={report.cancelReasons.map(r => [
              r.reason === "no_answer" ? "لا يرد" : cancelReasonLabel(r.reason),
              r.count,
            ])}
          />
        )}
      </div>
    </div>
  );
}

const blank: Costs = { adSpend: 0, unitCost: 0, packCost: 0, returnCost: 0 };

function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div className="ops-stat">
      <p>{label}</p>
      <strong className="num">{value}</strong>
      {hint && <small>{hint}</small>}
    </div>
  );
}

function Table({
  title,
  head,
  rows,
}: {
  title: string;
  head: string[];
  rows: Array<Array<string | number>>;
}) {
  return (
    <section className="rep-card">
      <h2>{title}</h2>
      <table className="rep-table">
        <thead>
          <tr>
            {head.map(h => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j} className={j ? "num" : ""}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
