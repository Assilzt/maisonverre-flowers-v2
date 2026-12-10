import { sql } from "../repositories/connection.js";
import { loadBrand } from "../repositories/settings.js";
import { deliverTelegram } from "../integrations/telegram/client.js";

/**
 * Morning summary of yesterday, sent once a day to Telegram. Safe to call
 * every hour: it sends only after 08:00 Algiers time and only once a day.
 */
export async function sendDailyReport(now = new Date()) {
  if (!sql || !process.env.TELEGRAM_BOT_TOKEN) return { sent: false };
  const algiers = new Date(now.getTime() + 60 * 60 * 1000); // UTC+1, no DST
  if (algiers.getUTCHours() < 8) return { sent: false };
  const today = algiers.toISOString().slice(0, 10);
  const last =
    await sql`SELECT value FROM atlasio_settings WHERE key='daily_report_sent'`;
  if (last[0]?.value === today) return { sent: false };
  const [t] = await sql`SELECT COUNT(*)::int AS orders,
      COUNT(*) FILTER (WHERE status IN ('confirmed','shipped','delivered','returned') OR ecotrack_tracking IS NOT NULL)::int AS confirmed,
      COUNT(*) FILTER (WHERE status='cancelled')::int AS cancelled,
      COUNT(*) FILTER (WHERE status IN ('abandoned','complete','not_responding'))::int AS waiting
    FROM atlasio_orders WHERE status<>'trashed'
      AND created_at>=((${today}::date - 1) AT TIME ZONE 'Africa/Algiers')
      AND created_at<(${today}::date AT TIME ZONE 'Africa/Algiers')`;
  const [d] =
    await sql`SELECT COUNT(*) FILTER (WHERE status='delivered')::int AS delivered,
      COUNT(*) FILTER (WHERE status='returned')::int AS returned,
      COALESCE(SUM(price) FILTER (WHERE status='delivered'),0)::bigint AS revenue
    FROM atlasio_orders WHERE updated_at>=((${today}::date - 1) AT TIME ZONE 'Africa/Algiers')
      AND updated_at<(${today}::date AT TIME ZONE 'Africa/Algiers')`;
  const rate = t.orders ? Math.round((t.confirmed / t.orders) * 100) : 0;
  const { storeName } = await loadBrand();
  await deliverTelegram(
    [
      `📊 تقرير الأمس${storeName ? " — " + storeName : ""}`,
      `🛒 طلبات جديدة: ${t.orders}`,
      `✅ مؤكدة: ${t.confirmed} (${rate}%) · ❌ ملغاة: ${t.cancelled}`,
      `⏳ بانتظار الاتصال: ${t.waiting}`,
      `📦 سُلّمت أمس: ${d.delivered} · ↩️ رجعت: ${d.returned}`,
      `💰 مبيعات مسلّمة: ${Number(d.revenue).toLocaleString("en-US")} دج`,
    ].join("\n")
  );
  await sql`INSERT INTO atlasio_settings(key,value) VALUES('daily_report_sent',${today}) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value`;
  return { sent: true };
}
