import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import CreateUserForm from "./CreateUserForm";

vi.mock("../lib/auth", () => ({ fetchMe: vi.fn() }));
vi.mock("../lib/users", () => ({ createUser: vi.fn() }));
import { fetchMe } from "../lib/auth";
import { createUser } from "../lib/users";

const assign = vi.fn();

beforeEach(() => {
  vi.stubGlobal("location", { ...window.location, assign });
});

const member = { id: 2, email: "m@acme.co", full_name: "M", roles: [], is_admin: false, entity_id: 1, entity_name: "Acme" };
const admin = { ...member, id: 1, email: "admin@acme.co", is_admin: true };

describe("CreateUserForm", () => {
  it("lets an admin create a user", async () => {
    vi.mocked(fetchMe).mockResolvedValue(admin);
    vi.mocked(createUser).mockResolvedValue({ ...member, email: "nuevo@acme.test" });
    render(<CreateUserForm />);

    fireEvent.change(await screen.findByLabelText("Correo electrónico"), {
      target: { value: "nuevo@acme.test" },
    });
    fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: "correct-horse-1" } });
    fireEvent.change(screen.getByLabelText("Nombre completo"), { target: { value: "Nuevo Analista" } });
    fireEvent.change(screen.getByLabelText(/Roles de trabajo/), { target: { value: "analista, compras" } });
    fireEvent.click(screen.getByLabelText("Administrador de la entidad"));
    fireEvent.click(screen.getByRole("button", { name: "Crear usuario" }));

    expect(await screen.findByText("Usuario nuevo@acme.test creado.")).toBeInTheDocument();
    expect(createUser).toHaveBeenCalledWith({
      email: "nuevo@acme.test",
      password: "correct-horse-1",
      is_admin: true,
      full_name: "Nuevo Analista",
      roles: ["analista", "compras"],
    });
    expect(screen.getByLabelText("Correo electrónico")).toHaveValue("");
  });

  it("refuses non-admin users", async () => {
    vi.mocked(fetchMe).mockResolvedValue(member);
    render(<CreateUserForm />);
    expect(await screen.findByRole("alert")).toHaveTextContent("No tienes permisos para esta acción.");
    expect(screen.queryByRole("button", { name: "Crear usuario" })).not.toBeInTheDocument();
  });

  it("redirects anonymous visitors to login", async () => {
    vi.mocked(fetchMe).mockResolvedValue(null);
    render(<CreateUserForm />);
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/login"));
  });
});
