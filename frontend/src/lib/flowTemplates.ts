import { t } from "../i18n";
import type { FlowDefinition } from "./definition";

/** Key of the client-side "En blanco" template in the template pickers. */
export const BLANK_TEMPLATE_KEY = "__blank__";

/** A definition valid by construction (passes the schema and the graph rules), used by the "En blanco" template. */
export function blankDefinition(name: string): FlowDefinition {
  return {
    schema_version: "1.0",
    name,
    category: "otro",
    party_roles: [{ role: "titular", label: t("designer.blank.role"), kinds: ["individual", "legal_entity"], primary: true }],
    requirements: [],
    fields: [],
    stages: [{ key: "general", name: t("designer.blank.stage") }],
    steps: [
      {
        key: "paso_1",
        name: t("designer.blank.step"),
        kind: "checklist",
        stage: "general",
        config: { items: [t("designer.blank.item")] },
      },
    ],
  };
}

/** Folio prefix (3 uppercase letters) suggested from the name. */
export function suggestFolioPrefix(name: string): string {
  const letters = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z]/g, "");
  return (letters.slice(0, 3) || "FLU").padEnd(3, "X");
}
