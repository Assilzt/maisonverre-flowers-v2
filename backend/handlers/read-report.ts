import { sql } from "../repositories/index.js";
import { queryValue } from "../http/request.js";
import type { Request, Response } from "../http/contracts.js";

/**
 * Store report for a period and, optionally, one product. Counted in the
 * database over every order, not only the page shown on screen.
 *
 * Confirmed means the customer said yes, so it includes orders that later
 * shipped, were delivered or came back. Revenue counts the product price
 * only: the delivery fee goes to the delivery company.
 */
export async function report(request: Request, response: Response) {
  const from = queryValue(request, "from") || "1970-01-01",
    to = queryValue(request, "to") || "2100-01-01",
    product = (queryValue(request, "product") || "").slice(0, 80);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    response.status(400).json({ error: "Invalid dates" });
    return;
  }
  // Every query uses the same filter: period (Algiers time), product, no trash.
  const [totals] = await sql!`SELECT
      COUNT(*)::int AS orders,
      COUNT(*) FILTER (WHERE status IN ('confirmed','shipped','delivered','returned') OR ecotrack_tracking IS NOT NULL)::int AS confirmed,
      COUNT(*) FILTER (WHERE status='cancelled')::int AS cancelled,
      COUNT(*) FILTER (WHERE status IN ('abandoned','complete','not_responding'))::int AS waiting,
      COUNT(*) FILTER (WHERE ecotrack_tracking IS NOT NULL OR status IN ('shipped','delivered','returned'))::int AS shipped,
      COUNT(*) FILTER (WHERE status='delivered')::int AS delivered,
      COUNT(*) FILTER (WHERE status='returned')::int AS returned,
      COALESCE(SUM(price) FILTER (WHERE status='delivered'),0)::bigint AS revenue,
      COALESCE(SUM(quantity) FILTER (WHERE status='delivered'),0)::int AS units,
      COALESCE(SUM(price) FILTER (WHERE (ecotrack_tracking IS NOT NULL OR status='shipped') AND status NOT IN ('delivered','returned','cancelled')),0)::bigint AS in_transit,
      COALESCE(ROUND(AVG(price) FILTER (WHERE status IN ('confirmed','shipped','delivered','returned'))),0)::int AS basket
    FROM atlasio_orders WHERE status<>'trashed' AND (${product}='' OR product_slug=${product}) AND created_at>=(${from}::date AT TIME ZONE 'Africa/Algiers') AND created_at<((${to}::date+INTERVAL '1 day') AT TIME ZONE 'Africa/Algiers')`;
  const byProduct =
    await sql!`SELECT product_slug AS slug, MAX(order_snapshot->>'name') AS name,
      COUNT(*)::int AS orders,
      COUNT(*) FILTER (WHERE status IN ('confirmed','shipped','delivered','returned') OR ecotrack_tracking IS NOT NULL)::int AS confirmed,
      COUNT(*) FILTER (WHERE status='delivered')::int AS delivered,
      COUNT(*) FILTER (WHERE status='returned')::int AS returned,
      COALESCE(SUM(price) FILTER (WHERE status='delivered'),0)::bigint AS revenue
    FROM atlasio_orders WHERE status<>'trashed' AND (${product}='' OR product_slug=${product}) AND created_at>=(${from}::date AT TIME ZONE 'Africa/Algiers') AND created_at<((${to}::date+INTERVAL '1 day') AT TIME ZONE 'Africa/Algiers') GROUP BY product_slug ORDER BY orders DESC`;
  const byWilaya =
    await sql!`SELECT COALESCE(NULLIF(regexp_replace(COALESCE(wilaya,''),'^\\s*\\d+\\s*-\\s*',''),''),'غير محددة') AS name,
      COUNT(*)::int AS orders,
      COUNT(*) FILTER (WHERE status='delivered')::int AS delivered,
      COUNT(*) FILTER (WHERE status='returned')::int AS returned
    FROM atlasio_orders WHERE status<>'trashed' AND (${product}='' OR product_slug=${product}) AND created_at>=(${from}::date AT TIME ZONE 'Africa/Algiers') AND created_at<((${to}::date+INTERVAL '1 day') AT TIME ZONE 'Africa/Algiers') GROUP BY 1 ORDER BY orders DESC LIMIT 8`;
  const cancelReasons =
    await sql!`SELECT COALESCE(NULLIF(contact_result,''),'other') AS reason, COUNT(*)::int AS count
    FROM atlasio_orders WHERE status<>'trashed' AND (${product}='' OR product_slug=${product}) AND created_at>=(${from}::date AT TIME ZONE 'Africa/Algiers') AND created_at<((${to}::date+INTERVAL '1 day') AT TIME ZONE 'Africa/Algiers') AND status='cancelled' GROUP BY 1 ORDER BY count DESC`;
  const daily =
    await sql!`SELECT to_char(created_at AT TIME ZONE 'Africa/Algiers','YYYY-MM-DD') AS day,
      COUNT(*)::int AS orders,
      COUNT(*) FILTER (WHERE status IN ('confirmed','shipped','delivered','returned') OR ecotrack_tracking IS NOT NULL)::int AS confirmed
    FROM atlasio_orders WHERE status<>'trashed' AND (${product}='' OR product_slug=${product}) AND created_at>=(${from}::date AT TIME ZONE 'Africa/Algiers') AND created_at<((${to}::date+INTERVAL '1 day') AT TIME ZONE 'Africa/Algiers') GROUP BY 1 ORDER BY 1 DESC LIMIT 31`;
  const n = (value: unknown) => Number(value) || 0;
  response.status(200).json({
    totals: Object.fromEntries(
      Object.entries(totals || {}).map(([key, value]) => [key, n(value)])
    ),
    byProduct: byProduct.map(row => ({ ...row, revenue: n(row.revenue) })),
    byWilaya,
    cancelReasons,
    daily: daily.reverse(),
  });
}
