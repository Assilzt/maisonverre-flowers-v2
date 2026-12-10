import {
  beforeAll,
  afterAll,
  beforeEach,
  describe,
  it,
  expect,
  vi,
} from "vitest";
import { testDatabase } from "./database";
import { sql } from "../backend/repositories/connection";
import { createOrder } from "../backend/handlers/create";
import { updateOrders } from "../backend/handlers/update";
import { readOrders } from "../backend/handlers/read";
import { issueSession } from "../backend/auth/session";
import { allowedActions, orderStage, canTrash } from "../shared/order-flow";
import media from "../api/media";
import { validatePage } from "../backend/services/pages";
import { DEFAULT_PRODUCT } from "../shared/catalog";
import type { Request, Response } from "../backend/http/contracts";

let db: Awaited<ReturnType<typeof testDatabase>>;
function capture() {
  let code = 200,
    body: unknown = {},
    sent: unknown;
  const headers: Record<string, string> = {};
  const response: Response = {
    status(n) {
      code = n;
      return this;
    },
    json(value) {
      body = value;
    },
    setHeader(name, value) {
      headers[name] = value;
    },
    send(value) {
      sent = value;
    },
  };
  return {
    response,
    headers,
    get code() {
      return code;
    },
    get body() {
      return body as Record<string, any>;
    },
    get sent() {
      return sent;
    },
  };
}
const admin = (body: unknown, method = "PATCH"): Request => ({
  method,
  headers: { cookie: "mv_session=" + issueSession() },
  body,
});
const patch = async (body: Record<string, unknown>) => {
  const c = capture();
  await updateOrders(admin(body), c.response, body);
  return c;
};
const newOrder = async (extra: Record<string, unknown> = {}) => {
  const body = {
    leadId: "AT-" + crypto.randomUUID(),
    leadToken: crypto.randomUUID(),
    status: "complete",
    phone: "0551234567",
    quantity: 3,
    fullName: "Flow test",
    wilaya: "05 - باتنة",
    commune: "Batna",
    ...extra,
  };
  await createOrder(
    { method: "POST", headers: {}, body },
    capture().response,
    body
  );
  const [row] =
    await sql!`SELECT id,status FROM atlasio_orders WHERE lead_id=${body.leadId}`;
  return row as { id: number; status: string };
};

beforeAll(async () => {
  vi.stubEnv("DASHBOARD_PASSWORD", "fixture-only-password");
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "");
  db = await testDatabase();
});
beforeEach(async () => {
  await db.exec(
    "TRUNCATE atlasio_orders,mv_notification_outbox,mv_rate_limits,mv_media RESTART IDENTITY CASCADE"
  );
});
afterAll(async () => {
  await db.close();
  vi.unstubAllEnvs();
});

describe("order flow", () => {
  it("offers only the next sensible steps", () => {
    expect(allowedActions({ status: "complete", phone: "0551234567" })).toEqual(
      [
        "confirm",
        "no_answer",
        "busy",
        "call_later",
        "wrong_number",
        "refused",
        "cancel",
      ]
    );
    expect(allowedActions({ status: "abandoned", phone: "055" })).not.toContain(
      "confirm"
    );
    expect(allowedActions({ status: "confirmed" })).toEqual([
      "ship",
      "unconfirm",
      "cancel",
    ]);
    expect(allowedActions({ status: "cancelled" })).toEqual(["reopen"]);
    expect(
      allowedActions({ status: "shipped", ecotrack_tracking: "T1" })
    ).toEqual([]);
    expect(allowedActions({ status: "delivered" })).toEqual([]);
    expect(orderStage({ status: "confirmed" })).toEqual({ step: 1 });
    expect(orderStage({ status: "cancelled" }).ended).toBe("cancelled");
    expect(canTrash({ status: "shipped", ecotrack_tracking: "T1" })).toBe(
      false
    );
  });

  it("moves an order step by step and refuses jumps", async () => {
    const order = await newOrder();
    expect((await patch({ id: order.id, status: "complete" })).code).toBe(409);
    expect(
      (await patch({ action: "contact", id: order.id, result: "confirmed" }))
        .code
    ).toBe(200);
    expect(
      (await patch({ action: "contact", id: order.id, result: "busy" })).code
    ).toBe(409);
    expect((await patch({ id: order.id, status: "complete" })).code).toBe(200);
    expect((await patch({ id: order.id, status: "confirmed" })).code).toBe(200);
    expect((await patch({ id: order.id, status: "cancelled" })).code).toBe(200);
    expect((await patch({ id: order.id, status: "confirmed" })).code).toBe(409);
    const reopened = await patch({ id: order.id, status: "complete" });
    expect(reopened.code).toBe(200);
    expect(reopened.body.order.status).toBe("complete");
  });

  it("will not confirm an order with an incomplete phone", async () => {
    const order = await newOrder({ status: "abandoned", phone: "055" });
    const c = await patch({
      action: "contact",
      id: order.id,
      result: "confirmed",
    });
    expect(c.code).toBe(409);
  });

  it("cancels a new order with a reason and can bring it back", async () => {
    const order = await newOrder();
    const cancelled = await patch({
      id: order.id,
      status: "cancelled",
      reason: "duplicate",
    });
    expect(cancelled.code).toBe(200);
    expect(cancelled.body.order.status).toBe("cancelled");
    expect(cancelled.body.order.contact_result).toBe("duplicate");
    const back = await patch({ id: order.id, status: "complete" });
    expect(back.body.order.status).toBe("complete");
  });

  it("will not cancel an order whose parcel is on its way", async () => {
    const order = await newOrder();
    await sql!`UPDATE atlasio_orders SET status='confirmed',ecotrack_tracking='T-7' WHERE id=${order.id}`;
    const c = await patch({ id: order.id, status: "cancelled" });
    expect(c.code).toBe(409);
  });

  it("will not trash an order whose parcel is on its way", async () => {
    const order = await newOrder();
    await sql!`UPDATE atlasio_orders SET status='shipped',ecotrack_tracking='T-9' WHERE id=${order.id}`;
    expect((await patch({ action: "trash", id: order.id })).code).toBe(409);
  });
});

describe("repeated phone numbers", () => {
  it("saves a second order from the same phone within a day and flags it", async () => {
    const first = await newOrder();
    const second = await newOrder();
    const rows =
      await sql!`SELECT id,order_snapshot FROM atlasio_orders ORDER BY id`;
    expect(rows).toHaveLength(2);
    expect(rows[0].order_snapshot.duplicateOf).toBeUndefined();
    expect(rows[1].order_snapshot.duplicateOf).toMatch(/^AT-/);
    expect(first.id).not.toBe(second.id);
  });
});

describe("image upload", () => {
  const png =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  it("stores an image once and serves it with a long cache", async () => {
    const up = capture();
    await media(admin({ type: "image/png", data: png }, "POST"), up.response);
    expect(up.code).toBe(200);
    expect(up.body.src).toMatch(/^\/api\/media\?id=[a-f0-9]{24}$/);
    const again = capture();
    await media(
      admin({ type: "image/png", data: png }, "POST"),
      again.response
    );
    expect(again.body.src).toBe(up.body.src);
    const get = capture();
    await media(
      {
        method: "GET",
        headers: {},
        query: { id: up.body.src.split("=")[1] },
      },
      get.response
    );
    expect(get.code).toBe(200);
    expect(get.headers["Content-Type"]).toBe("image/png");
    expect(get.headers["Cache-Control"]).toContain("immutable");
    expect(Buffer.isBuffer(get.sent)).toBe(true);
  });
  it("rejects uploads from visitors and files that are not images", async () => {
    const visitor = capture();
    await media(
      { method: "POST", headers: {}, body: { type: "image/png", data: png } },
      visitor.response
    );
    expect(visitor.code).toBe(401);
    const bad = capture();
    await media(admin({ type: "text/html", data: png }, "POST"), bad.response);
    expect(bad.code).toBe(400);
  });
});

describe("planting guide", () => {
  it("keeps filled steps with uploaded photos and drops empty ones", () => {
    const page = validatePage({
      ...DEFAULT_PRODUCT,
      guide: [
        {
          title: "ازرع",
          text: "خطوة",
          image: "/api/media?id=0123456789abcdef01234567",
        },
        { title: "", text: "" },
      ],
    });
    expect(page.guide).toEqual([
      {
        title: "ازرع",
        text: "خطوة",
        image: "/api/media?id=0123456789abcdef01234567",
      },
    ]);
    expect(() =>
      validatePage({
        ...DEFAULT_PRODUCT,
        guide: [{ title: "x", text: "", image: "javascript:alert(1)" }],
      })
    ).toThrow();
  });

  it("moves an order to follow-up after 3 unanswered calls", async () => {
    const order = await newOrder();
    for (const result of ["no_answer", "busy"])
      expect(
        (await patch({ action: "contact", id: order.id, result })).code
      ).toBe(200);
    const third = await patch({
      action: "contact",
      id: order.id,
      result: "no_answer",
    });
    expect(third.code).toBe(200);
    expect(third.body.order.status).toBe("not_responding");
  });

  it("reports totals, flags risky phones and serves the Sheets CSV", async () => {
    const first = await newOrder();
    await patch({ id: first.id, status: "cancelled", reason: "duplicate" });
    await newOrder();
    const saved = await patch({
      resource: "settings",
      storeName: "  متجر   الورد ",
      blockedPhones: "+213551234567\nbad",
      sheetsKey: true,
    });
    expect(saved.code).toBe(200);
    expect(saved.body.storeName).toBe("متجر الورد");
    expect(saved.body.blockedPhones).toBe("0551234567");
    expect(saved.body.sheetsKey).toMatch(/^[0-9a-f]{32}$/);
    expect(saved.body.geminiKey).toBeUndefined();

    const read = async (query: Record<string, string>) => {
      const c = capture();
      await readOrders(
        { method: "GET", headers: admin({}).headers, query },
        c.response
      );
      return c;
    };
    const report = await read({ resource: "report" });
    expect(report.code).toBe(200);
    expect(report.body.totals.orders).toBe(2);
    expect(report.body.totals.cancelled).toBe(1);
    expect(report.body.cancelReasons[0].reason).toBe("duplicate");
    expect(report.body.byProduct.length).toBe(1);

    const list = await read({});
    expect(list.body.orders[0].blocked).toBe(true);
    expect(
      list.body.orders.find((o: any) => o.id !== first.id).past_cancels
    ).toBe(1);
    expect(list.body.products[0].count).toBe(2);

    const csv = capture();
    await readOrders(
      {
        method: "GET",
        headers: {},
        query: { resource: "csv", key: saved.body.sheetsKey },
      },
      csv.response
    );
    expect(csv.code).toBe(200);
    expect(String(csv.sent)).toContain("0551234567");
    const denied = capture();
    await readOrders(
      { method: "GET", headers: {}, query: { resource: "csv", key: "nope" } },
      denied.response
    );
    expect(denied.code).toBe(401);
  });

  it("accepts dotted Gemini keys and turns speech into a playable WAV", async () => {
    const fakeKey = "AQ.fake-test-key-000000000000000000";
    const saved = await patch({ resource: "settings", geminiKey: fakeKey });
    expect(saved.code).toBe(200);
    expect(saved.body.aiConfigured).toBe(true);
    const pcm = Buffer.alloc(480).toString("base64");
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      inlineData: {
                        mimeType: "audio/L16;codec=pcm;rate=24000",
                        data: pcm,
                      },
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200 }
        )
    );
    vi.stubGlobal("fetch", fetchMock);
    try {
      const voice = await patch({
        resource: "ai",
        task: "voice",
        input: "مرحبا",
        voice: "Kore",
      });
      expect(voice.code).toBe(200);
      const wav = Buffer.from(voice.body.audio.split(",")[1], "base64");
      expect(wav.subarray(0, 4).toString()).toBe("RIFF");
      expect(wav.length).toBe(44 + 480);
      const call = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
      expect(call[0]).toContain("tts");
      expect(
        (call[1].headers as Record<string, string>)["x-goog-api-key"]
      ).toBe(fakeKey);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
