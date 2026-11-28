import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../../lib/api";
import type * as Cases from "../../../lib/cases";
import DatosTab from "./DatosTab";
import PasosTab from "./PasosTab";
import { caseFixture } from "./fixtures";

vi.mock("../../../lib/cases", async (original) => ({
  ...(await original<typeof Cases>()),
  confirmField: vi.fn(),
  submitStep: vi.fn(),
}));
import { confirmField, submitStep } from "../../../lib/cases";

function withQueries(node: ReactNode) {
  return <QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>;
}

describe("conflict resolution", () => {
  it("shows the careo with both candidates and confirms the chosen one", async () => {
    vi.mocked(confirmField).mockResolvedValue({});
    const onChanged = vi.fn().mockResolvedValue(undefined);
    render(withQueries(<DatosTab detail={caseFixture()} onChanged={onChanged} userName="Luis Analista" />));

    expect(screen.getByText("Los documentos no coinciden")).toBeInTheDocument();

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
    render(<PasosTab detail={caseFixture()} onChanged={onChanged} />);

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
