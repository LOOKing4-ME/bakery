import { z } from "zod";

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email());
export const passwordSchema = z.string().min(8).max(128);
export const nameSchema = z.string().trim().min(1).max(80);

export const registerInput = z.object({ email: emailSchema, password: passwordSchema, name: nameSchema });
export const loginInput = z.object({ email: emailSchema, password: z.string().min(1).max(128) });
