import { z } from "zod";
import { normalizePhone } from "./phone";

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email());
export const passwordSchema = z.string().min(8).max(128);
export const nameSchema = z.string().trim().min(1).max(80);

/** Mongolian mobile number in any accepted spelling → E.164. */
export const phoneSchema = z
  .string()
  .transform((v, ctx) => {
    const phone = normalizePhone(v);
    if (!phone) {
      ctx.addIssue({ code: "custom", message: "INVALID_PHONE" });
      return z.NEVER;
    }
    return phone;
  });

/** Empty string → undefined, so an untouched optional form field means "not given". */
export const optionalEmailSchema = z
  .string()
  .optional()
  .transform((v) => (v?.trim() ? v : undefined))
  .pipe(emailSchema.optional());

export const registerInput = z.object({
  name: nameSchema,
  phone: phoneSchema,
  password: passwordSchema,
  email: optionalEmailSchema,
});

/** What a pending registration keeps with its OTP until the code is entered. */
export const pendingRegistration = z.object({
  name: nameSchema,
  email: z.string().nullable(),
  passwordHash: z.string().min(1),
});
