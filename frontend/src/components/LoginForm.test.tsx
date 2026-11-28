import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../lib/api";
import LoginForm from "./LoginForm";

vi.mock("../lib/auth", () => ({ login: vi.fn() }));
import { login } from "../lib/auth";

const assign = vi.fn();

beforeEach(() => {
  vi.stubGlobal("location", { ...window.location, assign });
});

function submit() {
  fireEvent.change(screen.getByLabelText("Correo electrónico"), { target: { value: "a@b.co" } });
  fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: "secret-pass" } });
  fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
}

describe("LoginForm", () => {
  it("shows the translated error for a failed login", async () => {
    vi.mocked(login).mockRejectedValue(new ApiRequestError(401, "auth.invalid_credentials"));
    render(<LoginForm />);
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent("Correo o contraseña incorrectos.");
    expect(assign).not.toHaveBeenCalled();
  });

  it("navigates home on success", async () => {
    vi.mocked(login).mockResolvedValue({
      id: 1, email: "a@b.co", full_name: "A", roles: [], is_admin: false, entity_id: 1, entity_name: "Acme",
    });
    render(<LoginForm />);
    submit();
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/"));
    expect(login).toHaveBeenCalledWith("a@b.co", "secret-pass");
  });
});
