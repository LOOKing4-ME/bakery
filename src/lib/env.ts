import path from "node:path";
import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  DATA_ENCRYPTION_KEY: z
    .string()
    .refine((v) => Buffer.from(v, "base64").length === 32, "must be 32 bytes, base64-encoded"),
  APP_URL: z.string().url(),
  SMS_DRIVER: z.enum(["console", "memory"]).default("console"),
  EMAIL_DRIVER: z.enum(["console", "memory"]).default("console"),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  // E2E only: when set, SMS and email are appended to <dir>/{sms,email}.jsonl so Playwright can read them.
  OUTBOX_DIR: z.string().min(1).optional(),
  // Local folder for processed images (V1 ImageStore). Production storage is still an open question.
  UPLOAD_DIR: z.string().min(1).default(".uploads"),
  // Order reference and chat photos. Never served by /media; only /orders/media checks who may see them.
  PRIVATE_UPLOAD_DIR: z.string().min(1).default(".uploads-private"),
  // Payments (SPEC-payments.md). "memory" is for tests and development; the gateway refuses it in production.
  PAYMENT_GATEWAY: z.enum(["memory", "qpay"]).default("memory"),
  QPAY_BASE_URL: z.string().url().optional(),
  QPAY_CLIENT_ID: z.string().min(1).optional(),
  QPAY_CLIENT_SECRET: z.string().min(1).optional(),
  QPAY_INVOICE_CODE: z.string().min(1).optional(),
  // Shared secret in the callback URL; the callback is still only a signal to check with QPay.
  QPAY_CALLBACK_SECRET: z.string().min(32, "must be at least 32 characters").optional(),
}).superRefine((e, ctx) => {
  if (e.PAYMENT_GATEWAY !== "qpay") return;
  for (const key of ["QPAY_BASE_URL", "QPAY_CLIENT_ID", "QPAY_CLIENT_SECRET", "QPAY_INVOICE_CODE", "QPAY_CALLBACK_SECRET"] as const)
    if (!e[key]) ctx.addIssue({ code: "custom", path: [key], message: "required when PAYMENT_GATEWAY=qpay" });
}).refine((e) => !(e.NODE_ENV === "production" && e.OUTBOX_DIR), {
  message: "OUTBOX_DIR must not be set in production",
  path: ["OUTBOX_DIR"],
}).refine((e) => path.resolve(e.UPLOAD_DIR) !== path.resolve(e.PRIVATE_UPLOAD_DIR), {
  message: "PRIVATE_UPLOAD_DIR must differ from UPLOAD_DIR",
  path: ["PRIVATE_UPLOAD_DIR"],
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | undefined;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment: ${issues}`);
  }
  return parsed.data;
}

/** Validated environment. Throws on first access if anything is missing or malformed. */
export function env(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}
