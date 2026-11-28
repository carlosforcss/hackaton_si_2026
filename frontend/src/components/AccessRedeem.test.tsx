import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../lib/api";
import AccessRedeem from "./AccessRedeem";

vi.mock("../lib/access", () => ({ redeemLink: vi.fn() }));
import { redeemLink } from "../lib/access";

const TOKEN = "T".repeat(43);

describe("AccessRedeem", () => {
  it("grants access and clears the token from the address bar", async () => {
    window.history.replaceState(null, "", `/acceso#${TOKEN}`);
    vi.mocked(redeemLink).mockResolvedValue({ resource_type: "document", resource_id: "d1" });
    render(<AccessRedeem />);
    expect(await screen.findByText("Acceso concedido.")).toBeInTheDocument();
    expect(redeemLink).toHaveBeenCalledWith(TOKEN);
    expect(window.location.hash).toBe("");
  });

  it("shows the translated error and still clears the token", async () => {
    window.history.replaceState(null, "", `/acceso#${TOKEN}`);
    vi.mocked(redeemLink).mockRejectedValue(new ApiRequestError(404, "access.invalid_link"));
    render(<AccessRedeem />);
    expect(await screen.findByRole("alert")).toHaveTextContent("El enlace no es válido o ya expiró.");
    expect(window.location.hash).toBe("");
  });

  it("reports an incomplete link without calling the API", async () => {
    window.history.replaceState(null, "", "/acceso");
    render(<AccessRedeem />);
    expect(await screen.findByText("Este enlace está incompleto.")).toBeInTheDocument();
    expect(redeemLink).not.toHaveBeenCalled();
  });
});
