import { describe, expect, it } from "vitest";
import { parseEnv } from "@/lib/env";
import { gatewayFor, memoryGateway, paymentGateway } from "./index";
import { QPayGateway } from "./qpay";

const base = {
  DATABASE_URL: "postgresql://u:p@localhost:5433/db",
  DATA_ENCRYPTION_KEY: Buffer.alloc(32).toString("base64"),
  APP_URL: "http://localhost:3000",
};
const qpay = {
  PAYMENT_GATEWAY: "qpay",
  QPAY_BASE_URL: "https://merchant-sandbox.qpay.mn",
  QPAY_CLIENT_ID: "c",
  QPAY_CLIENT_SECRET: "s",
  QPAY_INVOICE_CODE: "I",
  QPAY_CALLBACK_SECRET: "x".repeat(32),
};

describe("gatewayFor", () => {
  it("uses the shared memory gateway outside production", () => {
    expect(gatewayFor(parseEnv(base))).toBe(memoryGateway);
    expect(gatewayFor(parseEnv({ ...base, NODE_ENV: "development" }))).toBe(memoryGateway);
  });

  it("is the memory gateway in the test environment", () => {
    expect(paymentGateway()).toBe(memoryGateway);
  });

  it("uses QPay when configured, and refuses the memory gateway in production", () => {
    expect(gatewayFor(parseEnv({ ...base, ...qpay }))).toBeInstanceOf(QPayGateway);
    expect(gatewayFor(parseEnv({ ...base, ...qpay, NODE_ENV: "production" }))).toBeInstanceOf(QPayGateway);
    expect(() => gatewayFor(parseEnv({ ...base, NODE_ENV: "production" }))).toThrow(/memory payment gateway/);
  });
});
