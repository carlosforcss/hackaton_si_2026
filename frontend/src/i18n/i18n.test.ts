import { describe, expect, it } from "vitest";
import { es } from "./es";
import { t, tEnum, tError } from "./index";
import { ERROR_CODES } from "../lib/errorCodes";

describe("i18n", () => {
  it("interpolates params", () => {
    expect(t("home.greeting", { email: "a@b.c" })).toBe("Hola, a@b.c");
  });

  it("translates known error codes", () => {
    expect(tError("auth.invalid_credentials")).toBe("Correo o contraseña incorrectos. Revise sus datos o recupere su contraseña.");
  });

  it("falls back to the unknown error", () => {
    expect(tError("nope")).toBe(es["errors.unknown"]);
    expect(tError(undefined)).toBe(es["errors.unknown"]);
  });

  it("translates server enums and keeps unknown values visible", () => {
    expect(tEnum("status.step", "in_review")).toBe("En revisión");
    expect(tEnum("event", "document.validated", { subject: "INE" })).toBe("Documento validado: INE");
    expect(tEnum("status.step", "brand_new_state")).toBe("brand_new_state");
  });

  it("has a Spanish message for every error code", () => {
    for (const code of ERROR_CODES) {
      expect(es, `missing errors.${code}`).toHaveProperty(`errors.${code}`);
    }
  });
});
