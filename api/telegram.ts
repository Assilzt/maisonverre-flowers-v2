import { getBody, headerValue, isAdmin } from "../backend/http/request.js";
import type { Request, Response } from "../backend/http/contracts.js";
import { flushNotifications } from "../backend/jobs/notifications.js";
import {
  connectWebhook,
  handleCallback,
  isTelegramWebhook,
} from "../backend/integrations/telegram/webhook.js";
export default async function telegram(request: Request, response: Response) {
  if (request.method !== "POST") {
    response.status(405).json({ error: "Method not allowed" });
    return;
  }
  // Button taps from Telegram, checked by the secret it sends back.
  if (isTelegramWebhook(request)) {
    try {
      await handleCallback(request, getBody(request.body));
    } catch (error) {
      console.error(
        "Telegram callback",
        error instanceof Error ? error.message : "unknown"
      );
    }
    response.status(200).json({ ok: true });
    return;
  }
  if (!isAdmin(request)) {
    response.status(401).json({ error: "غير مصرح" });
    return;
  }
  if (getBody(request.body).action === "connect") {
    try {
      const host = String(
        headerValue(request, "x-forwarded-host") ||
          headerValue(request, "host") ||
          ""
      ).split(",")[0];
      await connectWebhook(host);
      response.status(200).json({ ok: true });
    } catch (error) {
      response
        .status(400)
        .json({
          error: error instanceof Error ? error.message : "تعذر ربط تيليغرام",
        });
    }
    return;
  }
  response.status(200).json(await flushNotifications());
}
