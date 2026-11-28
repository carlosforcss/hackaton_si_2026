import { ApiRequestError } from "../lib/api";
import { tError } from "../i18n";

/** Translated message for any thrown value; non-API errors map to `errors.unknown`. */
export function errorText(error: unknown): string {
  return tError(error instanceof ApiRequestError ? error.code : undefined);
}
