import { describe, expect, it, vi } from "vitest";
import { QPayGateway } from "./qpay";

const config = { baseUrl: "https://merchant-sandbox.qpay.mn", clientId: "client", clientSecret: "s3cret", invoiceCode: "BAKERY_INVOICE" };
const NOW = new Date("2026-11-22T10:00:00Z");
const input = { ref: "K7Q2-M9XD-deposit", amount: 40000, description: "Урьдчилгаа K7Q2-M9XD", callbackUrl: "http://x/cb?t=1", expiresAt: NOW };

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const token = (access = "tok-1", expiresIn = 3600) => json(200, { token_type: "bearer", access_token: access, expires_in: expiresIn, refresh_token: "r" });

function setup(...responses: (Response | Error)[]) {
  const fetch = vi.fn(async () => {
    const next = responses.shift();
    if (!next) throw new Error("unexpected request");
    if (next instanceof Error) throw next;
    return next;
  });
  let clock = NOW.getTime();
  const g = new QPayGateway(config, { fetch, now: () => new Date(clock) });
  return { g, fetch, advance: (ms: number) => (clock += ms) };
}

const call = (fetch: ReturnType<typeof setup>["fetch"], i: number) => {
  const [url, init] = fetch.mock.calls[i] as unknown as [string, RequestInit];
  return { url, method: init.method, headers: new Headers(init.headers), body: init.body ? JSON.parse(String(init.body)) : undefined };
};

describe("QPayGateway", () => {
  it("gets a token with basic auth, then creates an invoice with it", async () => {
    const { g, fetch } = setup(
      token(),
      json(200, { invoice_id: "inv-9", qr_text: "0002010102", qr_image: "iVBORw0KGgo=", qPay_shortUrl: "https://s.qpay.mn/x", urls: [{ name: "Khan bank", description: "Хаан банк", logo: "https://l/khan.png", link: "khanbank://q?qPay_QRcode=1" }] }),
    );
    const r = await g.createInvoice(input);
    expect(r).toEqual({
      ok: true,
      value: {
        invoiceId: "inv-9",
        qrText: "0002010102",
        qrImage: "data:image/png;base64,iVBORw0KGgo=",
        shortUrl: "https://s.qpay.mn/x",
        links: [{ name: "Хаан банк", logo: "https://l/khan.png", link: "khanbank://q?qPay_QRcode=1" }],
      },
    });
    const auth = call(fetch, 0);
    expect(auth).toMatchObject({ url: "https://merchant-sandbox.qpay.mn/v2/auth/token", method: "POST" });
    expect(auth.headers.get("authorization")).toBe(`Basic ${Buffer.from("client:s3cret").toString("base64")}`);
    const inv = call(fetch, 1);
    expect(inv).toMatchObject({ url: "https://merchant-sandbox.qpay.mn/v2/invoice", method: "POST" });
    expect(inv.headers.get("authorization")).toBe("Bearer tok-1");
    expect(inv.body).toEqual({
      invoice_code: "BAKERY_INVOICE",
      sender_invoice_no: "K7Q2-M9XD-deposit",
      invoice_receiver_code: "terminal",
      invoice_description: "Урьдчилгаа K7Q2-M9XD",
      amount: 40000,
      callback_url: "http://x/cb?t=1",
    });
  });

  it("reuses the token until shortly before it expires", async () => {
    const empty = () => json(200, { count: 0, paid_amount: 0, rows: [] });
    const { g, fetch, advance } = setup(token("a", 3600), empty(), empty(), token("b", 3600), empty());
    await g.checkInvoice("inv-1");
    await g.checkInvoice("inv-1");
    expect(fetch).toHaveBeenCalledTimes(3);
    advance(3600_000 - 30_000); // within the last minute
    await g.checkInvoice("inv-1");
    expect(call(fetch, 4).headers.get("authorization")).toBe("Bearer b");
  });

  it("asks for a new token once when QPay says the old one is no good", async () => {
    const { g, fetch } = setup(token("old"), json(401, { error: "NO_CREDENDIALS" }), token("new"), json(200, { count: 0, rows: [] }));
    expect(await g.checkInvoice("inv-1")).toEqual({ ok: true, value: { payments: [] } });
    expect(call(fetch, 3).headers.get("authorization")).toBe("Bearer new");
  });

  it("reads only PAID rows when checking an invoice", async () => {
    const { g, fetch } = setup(
      token(),
      json(200, {
        count: 2,
        paid_amount: 40000,
        rows: [
          { payment_id: "pay-1", payment_status: "PAID", payment_amount: "40000.00", payment_currency: "MNT", payment_date: "2026-11-22T10:05:00.000Z" },
          { payment_id: "pay-2", payment_status: "FAILED", payment_amount: "40000.00", payment_currency: "MNT", payment_date: "2026-11-22T10:01:00.000Z" },
        ],
      }),
    );
    expect(await g.checkInvoice("inv-1")).toEqual({
      ok: true,
      value: { payments: [{ paymentId: "pay-1", amount: 40000, paidAt: new Date("2026-11-22T10:05:00.000Z") }] },
    });
    expect(call(fetch, 1)).toMatchObject({
      url: "https://merchant-sandbox.qpay.mn/v2/payment/check",
      method: "POST",
      body: { object_type: "INVOICE", object_id: "inv-1", offset: { page_number: 1, page_limit: 100 } },
    });
  });

  it("refunds and cancels with DELETE", async () => {
    const { g, fetch } = setup(token(), json(200, {}), json(200, {}));
    expect(await g.refund("pay-1")).toEqual({ ok: true, value: undefined });
    expect(await g.cancelInvoice("inv-1")).toEqual({ ok: true, value: undefined });
    expect(call(fetch, 1)).toMatchObject({ url: "https://merchant-sandbox.qpay.mn/v2/payment/refund/pay-1", method: "DELETE" });
    expect(call(fetch, 2)).toMatchObject({ url: "https://merchant-sandbox.qpay.mn/v2/invoice/inv-1", method: "DELETE" });
  });

  it("turns failures into results and never logs the secret or token", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const down = setup(new Error("ECONNRESET"));
    expect(await down.g.createInvoice(input)).toEqual({ ok: false, error: "GATEWAY_UNAVAILABLE" });
    const refused = setup(token(), json(400, { error: "INVOICE_CODE_INVALID" }));
    expect(await refused.g.createInvoice(input)).toEqual({ ok: false, error: "GATEWAY_REJECTED" });
    const server = setup(token(), json(502, "bad gateway"));
    expect(await server.g.checkInvoice("inv-1")).toEqual({ ok: false, error: "GATEWAY_UNAVAILABLE" });
    const garbage = setup(token(), json(200, { rows: "nope" }));
    expect(await garbage.g.checkInvoice("inv-1")).toEqual({ ok: false, error: "GATEWAY_UNAVAILABLE" });
    const noAuth = setup(json(401, {}));
    expect(await noAuth.g.checkInvoice("inv-1")).toEqual({ ok: false, error: "GATEWAY_UNAVAILABLE" });
    const logged = JSON.stringify(log.mock.calls);
    expect(logged).not.toContain("s3cret");
    expect(logged).not.toContain("tok-1");
    log.mockRestore();
  });
});

describe("QPayGateway edge cases", () => {
  it("reads expires_in as a Unix time, as QPay sends it", async () => {
    const empty = () => json(200, { rows: [] });
    const epoch = Math.floor(NOW.getTime() / 1000) + 600;
    const { g, fetch, advance } = setup(token("a", epoch), empty(), token("b", epoch + 3600), empty());
    await g.checkInvoice("inv-1");
    advance(600_000);
    await g.checkInvoice("inv-1");
    expect(call(fetch, 3).headers.get("authorization")).toBe("Bearer b");
  });

  it("gives up after a second 401, and on token or row shapes it cannot read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const twice = setup(token("a"), json(401, {}), token("b"), json(401, {}));
    expect(await twice.g.refund("pay-1")).toEqual({ ok: false, error: "GATEWAY_UNAVAILABLE" });
    const badToken = setup(json(200, { access_token: "" }));
    expect(await badToken.g.cancelInvoice("inv-1")).toEqual({ ok: false, error: "GATEWAY_UNAVAILABLE" });
    const badInvoice = setup(token(), json(200, { qr_text: "x" }));
    expect(await badInvoice.g.createInvoice(input)).toEqual({ ok: false, error: "GATEWAY_UNAVAILABLE" });
    const badRow = setup(token(), json(200, { rows: [{ payment_id: 1, payment_status: "PAID", payment_amount: "abc", payment_date: "x" }] }));
    expect(await badRow.g.checkInvoice("inv-1")).toEqual({ ok: false, error: "GATEWAY_UNAVAILABLE" });
    const unknown = setup(token(), json(404, { error: "PAYMENT_NOTFOUND" }));
    expect(await unknown.g.refund("pay-x")).toEqual({ ok: false, error: "GATEWAY_REJECTED" });
    vi.restoreAllMocks();
  });

  it("keeps a minimal invoice readable (no image, no links)", async () => {
    const { g } = setup(token(), json(200, { invoice_id: "inv-1", qr_text: "q" }));
    expect(await g.createInvoice(input)).toEqual({ ok: true, value: { invoiceId: "inv-1", qrText: "q", qrImage: null, shortUrl: null, links: [] } });
  });
});
