import { t } from "../../i18n";
import type { FlowDefinition } from "../../lib/definition";
import { blankDefinition, BLANK_TEMPLATE_KEY, suggestFolioPrefix } from "../../lib/flowTemplates";
import type { FlowTemplate } from "../../lib/flows";

/** Case type key used when the "En blanco" template is chosen in the wizard. */
export const BLANK_FLOW_KEY = "mi_primer_flujo";

export type FlowSpec = { key: string; name: string; folioPrefix: string; definition: FlowDefinition };

/** What the wizard creates for the chosen template key; null when the key matches nothing. */
export function flowSpecFor(templateKey: string | null, templates: FlowTemplate[] | undefined): FlowSpec | null {
  if (templateKey === BLANK_TEMPLATE_KEY) {
    const name = t("onboarding.flujo.blankName");
    return { key: BLANK_FLOW_KEY, name, folioPrefix: suggestFolioPrefix(name), definition: blankDefinition(name) };
  }
  const template = templates?.find((item) => item.key === templateKey);
  if (!template) return null;
  return {
    key: template.key,
    name: template.name,
    folioPrefix: template.folio_prefix,
    definition: template.definition,
  };
}
