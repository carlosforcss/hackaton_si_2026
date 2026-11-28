import { z } from "zod";
import { t, type MessageKey } from "../../i18n";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const emailSchema = z
  .string()
  .trim()
  .min(1, t("auth.validation.emailRequired"))
  .regex(EMAIL, t("auth.validation.emailInvalid"));

// Mirrors validate_new_password in backend/app/utils/security.py: 8 to 72 bytes (UTF-8).
const PASSWORD_MIN_BYTES = 8;
const PASSWORD_MAX_BYTES = 72;

function byteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

export const passwordRules: { label: MessageKey; error: MessageKey; ok: (value: string) => boolean }[] = [
  { label: "auth.password.min", error: "auth.validation.passwordMin", ok: (v) => byteLength(v) >= PASSWORD_MIN_BYTES },
  { label: "auth.password.max", error: "auth.validation.passwordMax", ok: (v) => byteLength(v) <= PASSWORD_MAX_BYTES },
];

export const newPasswordSchema = z.string().superRefine((value, ctx) => {
  const failed = passwordRules.find((rule) => !rule.ok(value));
  if (failed) ctx.addIssue({ code: "custom", message: t(failed.error) });
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, t("auth.validation.passwordRequired")),
});
export type LoginValues = z.infer<typeof loginSchema>;

export const registerSchema = z.object({
  full_name: z.string().trim().min(1, t("auth.validation.nameRequired")).max(200),
  entity_name: z.string().trim().min(1, t("auth.validation.orgRequired")).max(200),
  email: emailSchema,
  password: newPasswordSchema,
  accept: z.literal(true, { error: t("auth.validation.privacyRequired") }),
});
export type RegisterValues = z.infer<typeof registerSchema>;

export const recoverSchema = z.object({ email: emailSchema });
export type RecoverValues = z.infer<typeof recoverSchema>;
