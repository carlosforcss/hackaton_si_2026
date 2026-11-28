import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../lib/api";
import FieldsPanel from "./FieldsPanel";
import StepsPanel from "./StepsPanel";
import { caseFixture } from "./fixtures";

vi.mock("../../lib/cases", async (original) => ({
  ...(await original<typeof import("../../lib/cases")>()),
  confirmField: vi.fn(),
  submitStep: vi.fn(),
}));
import { confirmField, submitStep } from "../../lib/cases";

describe("conflict resolution", () => {
  it("shows both candidates with their origin and confirms the chosen one", async () => {
    vi.mocked(confirmField).mockResolvedValue({});
    const onChanged = vi.fn().mockResolvedValue(undefined);
    render(<FieldsPanel detail={caseFixture()} onChanged={onChanged} />);

    expect(screen.getByText("Valores distintos: elige el correcto.")).toBeInTheDocument();
    expect(screen.getByText(/Origen: Extraído de Constancia de situación fiscal/)).toBeInTheDocument();

    const buttons = screen.getAllByRole("button", { name: "Usar este valor" });
    fireEvent.click(buttons[1]);
    await waitFor(() => expect(confirmField).toHaveBeenCalledWith("case-1", "razon_social", { value_id: "v2" }));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
  });
});

describe("approval step", () => {
  it("lists what blocks the decision and surfaces the server refusal", async () => {
    vi.mocked(submitStep).mockRejectedValue(new ApiRequestError(409, "case.step_blocked"));
    const onChanged = vi.fn().mockResolvedValue(undefined);
    render(<StepsPanel detail={caseFixture()} onChanged={onChanged} />);

    expect(screen.getByText("Dato en conflicto: Razón social")).toBeInTheDocument();
    // asking for changes or rejecting needs a written reason
    expect(screen.getByRole("button", { name: "Rechazar" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Pedir cambios" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Aprobar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No se puede cerrar: hay datos en conflicto o documentos sin validar.",
    );
    expect(submitStep).toHaveBeenCalledWith("case-1", "dictamen_credito", { decision: "approve", note: undefined });
  });
});
