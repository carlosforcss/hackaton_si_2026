import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CreateUserForm } from "./CreateUserForm";

vi.mock("../../lib/users", () => ({ createUser: vi.fn() }));
import { createUser } from "../../lib/users";

const created = { id: 2, email: "nuevo@acme.test", full_name: "Nuevo Analista", roles: [], is_admin: false, entity_id: 1, entity_name: "Acme" };

describe("CreateUserForm", () => {
  it("creates a user and clears the form", async () => {
    vi.mocked(createUser).mockResolvedValue(created);
    const onCreated = vi.fn();
    render(<CreateUserForm onCreated={onCreated} />);

    fireEvent.change(screen.getByLabelText("Correo electrónico"), { target: { value: "nuevo@acme.test" } });
    fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: "correct-horse-1" } });
    fireEvent.change(screen.getByLabelText(/Nombre completo/), { target: { value: "Nuevo Analista" } });
    fireEvent.change(screen.getByLabelText(/Roles de trabajo/), { target: { value: "analista, compras" } });
    fireEvent.click(screen.getByLabelText("Administrador de la organización"));
    fireEvent.click(screen.getByRole("button", { name: "Crear usuario" }));

    expect(await screen.findByText("Usuario nuevo@acme.test creado.")).toBeInTheDocument();
    expect(createUser).toHaveBeenCalledWith({
      email: "nuevo@acme.test",
      password: "correct-horse-1",
      is_admin: true,
      full_name: "Nuevo Analista",
      roles: ["analista", "compras"],
    });
    expect(onCreated).toHaveBeenCalledWith(created);
    expect(screen.getByLabelText("Correo electrónico")).toHaveValue("");
  });

  it("asks for a valid email and a password before calling the API", () => {
    render(<CreateUserForm />);
    fireEvent.click(screen.getByRole("button", { name: "Crear usuario" }));
    expect(screen.getAllByRole("alert")).toHaveLength(2);
    expect(createUser).not.toHaveBeenCalled();
  });
});
