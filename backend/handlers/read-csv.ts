import { timingSafeEqual } from "node:crypto";
import { sql, loadAutomation } from "../repositories/index.js";
import { queryValue } from "../http/request.js";
import type { Request, Response } from "../http/contracts.js";

const same = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const cell = (value: unknown) => {
  const text = value === null || value === undefined ? "" : String(value);
  // Quote every cell; a leading = + - @ is neutralised for spreadsheets.
  const safe = /^[=+\-@]/.test(text) ? "'" + text : text;
  return '"' + safe.replace(/"/g, '""') + '"';
};

/**
 * Orders as CSV for Google Sheets: =IMPORTDATA("<this url>") refreshes by
 * itself. Protected by a secret key made in Settings, never the password.
 */
export async function ordersCsv(request: Request, response: Response) {
  const { sheetsKey } = await loadAutomation();
  const key = String(queryValue(request, "key") || "");
  if (!sheetsKey || !same(key, sheetsKey)) {
    response.status(401).json({ error: "رابط غير صالح" });
    return;
  }
  const rows =
    await sql!`SELECT id, lead_id, to_char(created_at AT TIME ZONE 'Africa/Algiers','YYYY-MM-DD HH24:MI') AS created, status, full_name, phone, wilaya, commune, COALESCE(order_snapshot->>'name', product_slug) AS product, quantity, price, delivery_fee, delivery_type, ecotrack_tracking, contact_result FROM atlasio_orders WHERE status<>'trashed' ORDER BY id DESC LIMIT 5000`;
  const head = [
    "id",
    "lead",
    "date",
    "status",
    "name",
    "phone",
    "wilaya",
    "commune",
    "product",
    "quantity",
    "price",
    "delivery_fee",
    "delivery",
    "tracking",
    "result",
  ];
  const body = rows.map(row => Object.values(row).map(cell).join(","));
  response.setHeader("Content-Type", "text/csv; charset=utf-8");
  response.setHeader("Cache-Control", "no-store");
  response.status(200).send?.("\ufeff" + [head.join(","), ...body].join("\n"));
}
