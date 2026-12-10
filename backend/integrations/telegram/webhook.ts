import { createHash, timingSafeEqual } from "node:crypto";
import { loadEcoSettings, rowById } from "../../repositories/index.js";
import type { Request, Response } from "../../http/contracts.js";
import { headerValue } from "../../http/request.js";
import { updateContact } from "../../handlers/update-contact.js";
import { updateStatus } from "../../handlers/update.js";
import { notificationText } from "../../jobs/notifications.js";
import { deliverTelegram, telegramApi } from "./client.js";

/** Secret Telegram sends back on every update; derived from the bot token. */
export const webhookSecret = () =>
  createHash("sha256")
    .update("mv-webhook:" + (process.env.TELEGRAM_BOT_TOKEN || ""))
    .digest("hex")
    .slice(0, 48);

export const isTelegramWebhook = (request: Request) => {
  const sent = String(
    headerValue(request, "x-telegram-bot-api-secret-token") || ""
  );
  const expected = webhookSecret();
  return (
    Boolean(process.env.TELEGRAM_BOT_TOKEN) &&
    sent.length === expected.length &&
    timingSafeEqual(Buffer.from(sent), Buffer.from(expected))
  );
};

/** Points the bot at this site so its buttons reach the store. */
export async function connectWebhook(host: string) {
  const result = await telegramApi("setWebhook", {
    url: `https://${host}/api/telegram`,
    secret_token: webhookSecret(),
    allowed_updates: ["callback_query"],
  });
  if (!result.ok) throw new Error(result.description || "تعذر ربط تيليغرام");
}

/** Runs a handler and keeps what it answered, without an HTTP round trip. */
function capture() {
  const out = { code: 200, body: {} as Record<string, unknown> };
  const response: Response = {
    status: code => {
      out.code = code;
      return response;
    },
    json: body => {
      out.body = body as Record<string, unknown>;
    },
    setHeader: () => {},
  };
  return { out, response };
}

type Callback = {
  id: string;
  data?: string;
  message?: { message_id: number; chat: { id: number | string } };
};

/** A tap on ✅ / ❌ under an order message. Same rules as the dashboard. */
export async function handleCallback(
  request: Request,
  update: { callback_query?: Callback }
) {
  const query = update.callback_query;
  if (!query?.data || !query.message) return;
  if (String(query.message.chat.id) !== String(process.env.TELEGRAM_CHAT_ID))
    return;
  const [kind, rawId] = query.data.split(":");
  const id = Number(rawId);
  const { out, response } = capture();
  if (kind === "c")
    await updateContact(
      request,
      response,
      { id, result: "confirmed" },
      await loadEcoSettings()
    );
  else if (kind === "x")
    await updateStatus(response, {
      id,
      status: "cancelled",
      reason: "refused",
    });
  else return;
  const ok = out.code === 200;
  await telegramApi("answerCallbackQuery", {
    callback_query_id: query.id,
    text: ok
      ? kind === "c"
        ? "تم تأكيد الطلب"
        : "تم إلغاء الطلب"
      : String(out.body.error || "تعذر التنفيذ"),
  });
  const order = await rowById(id);
  if (ok && order)
    await deliverTelegram(
      notificationText(order) +
        (kind === "c"
          ? "\n\n✅ تم التأكيد من تيليغرام"
          : "\n\n❌ أُلغي من تيليغرام"),
      query.message.message_id,
      []
    );
}
