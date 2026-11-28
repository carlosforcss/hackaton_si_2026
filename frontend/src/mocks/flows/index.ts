import type { Definition } from "../../lib/cases";
import altaProveedorJson from "./alta_proveedor.json";
import creditoPymeJson from "./credito_pyme.json";

/** Full example definitions (copies of backend/examples/*.json); typed through the narrow console `Definition`. */
export type FlowDefinition = Definition & Record<string, unknown>;

export const creditoPyme = creditoPymeJson as unknown as FlowDefinition;
export const altaProveedor = altaProveedorJson as unknown as FlowDefinition;
export const exampleFlows = { credito_pyme: creditoPyme, alta_proveedor: altaProveedor } as const;
