// Mirror of every `error.code` the backend emits, plus the client-side `network`.
// Any new backend ApiError code must be added here and to `i18n/es.ts`.
export const ERROR_CODES = [
  "validation_error",
  "rate_limit.too_many_requests",
  "auth.not_authenticated",
  "auth.invalid_credentials",
  "auth.session_invalid",
  "auth.csrf_failed",
  "auth.admin_required",
  "auth.email_taken",
  "access.invalid_link",
  "access.link_required",
  "service.unavailable",
  "http.404",
  "http.405",
  "internal_error",
  "network",
] as const;
