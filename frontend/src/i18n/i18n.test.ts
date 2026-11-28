import { describe, expect, it } from "vitest";
import { es } from "./es";
import { t, tError } from "./index";
import { ERROR_CODES } from "../lib/errorCodes";

describe("i18n", () => {
  it("interpolates params", () => {
    expect(t("home.greeting", { email: "a@b.c" })).toBe("Hola, a@b.c");
  });

  it("translates known error codes", () => {
    expect(tError("auth.invalid_credentials")).toBe("Correo o contraseña incorrectos.");
  });

  it("falls back to the unknown error", () => {
    expect(tError("nope")).toBe(es["errors.unknown"]);
    expect(tError(undefined)).toBe(es["errors.unknown"]);
  });

  it("has a Spanish message for every error code", () => {
    for (const code of ERROR_CODES) {
      expect(es, `missing errors.${code}`).toHaveProperty(`errors.${code}`);
    }
  });
});
