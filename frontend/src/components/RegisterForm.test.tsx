import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../lib/api";
import RegisterForm from "./RegisterForm";

vi.mock("../lib/auth", () => ({ registerEntity: vi.fn() }));
import { registerEntity } from "../lib/auth";

const assign = vi.fn();

beforeEach(() => {
  vi.stubGlobal("location", { ...window.location, assign });
});

function submit() {
  fireEvent.change(screen.getByLabelText("Nombre de la entidad"), { target: { value: "Acme" } });
  fireEvent.change(screen.getByLabelText("Correo electrónico"), { target: { value: "admin@acme.co" } });
  fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: "correct-horse-1" } });
  fireEvent.click(screen.getByRole("button", { name: "Crear entidad" }));
}

describe("RegisterForm", () => {
  it("shows the translated error when the email is taken", async () => {
    vi.mocked(registerEntity).mockRejectedValue(new ApiRequestError(409, "auth.email_taken"));
    render(<RegisterForm />);
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent("Ese correo ya está registrado.");
    expect(assign).not.toHaveBeenCalled();
  });

  it("submits the entered values and navigates home", async () => {
    vi.mocked(registerEntity).mockResolvedValue({
      id: 1, email: "admin@acme.co", full_name: "Admin", roles: [], is_admin: true, entity_id: 1, entity_name: "Acme",
    });
    render(<RegisterForm />);
    submit();
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/"));
    expect(registerEntity).toHaveBeenCalledWith({
      entity_name: "Acme",
      email: "admin@acme.co",
      password: "correct-horse-1",
    });
  });
});
