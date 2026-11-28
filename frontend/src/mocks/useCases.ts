import altaProveedorJson from "./flows/alta_proveedor.json";
import creditoPymeJson from "./flows/credito_pyme.json";

/** Use cases of the landing: name and required documents, straight from the two example flow definitions. */
export type UseCase = { key: string; name: string; documents: { key: string; label: string }[] };

const fromFlow = (key: string, flow: { name: string; requirements: { key: string; label: string }[] }): UseCase => ({
  key,
  name: flow.name,
  documents: flow.requirements.map(({ key: docKey, label }) => ({ key: docKey, label })),
});

export const USE_CASES: UseCase[] = [fromFlow("credito_pyme", creditoPymeJson), fromFlow("alta_proveedor", altaProveedorJson)];
