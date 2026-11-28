import { useQuery } from "@tanstack/react-query";
import { t } from "../../i18n";
import { BLANK_TEMPLATE_KEY, blankDefinition } from "../../lib/flowTemplates";
import { fetchFlowTemplates, type FlowTemplate } from "../../lib/flows";
import { Button, Check, Skeleton, StatusBadge } from "../ui";

/** Server templates, cached under the key every screen shares. */
export function useFlowTemplates() {
  return useQuery({ queryKey: ["flow-templates"], queryFn: fetchFlowTemplates, staleTime: 5 * 60_000 });
}

type Props = {
  value?: string;
  onChange: (key: string) => void;
  /** Overrides the fetched list (tests, previews). */
  templates?: FlowTemplate[];
};

function TemplateOption({
  name,
  description,
  stages,
  documents,
  checked,
  onSelect,
  group,
  value,
}: {
  name: string;
  description?: string | null;
  stages: string[];
  documents: string[];
  checked: boolean;
  onSelect: () => void;
  group: string;
  value: string;
}) {
  return (
    <li className={`template-option ${checked ? "template-option-checked" : ""}`}>
      <Check
        type="radio"
        name={group}
        value={value}
        checked={checked}
        onChange={onSelect}
        label={
          <span className="template-option-text">
            <span className="t-ui template-option-name">{name}</span>
            {description && <span className="t-small ink-2">{description}</span>}
            <span className="t-small ink-2">
              {stages.length ? t("designer.templates.stages", { list: stages.join(", ") }) : t("designer.templates.noStages")}
            </span>
            <span className="t-small ink-2">
              {documents.length
                ? t("designer.templates.documents", { list: documents.join(", ") })
                : t("designer.templates.noDocuments")}
            </span>
          </span>
        }
      />
    </li>
  );
}

/** Radio list of the bundled templates plus the client-side blank flow, each with its stages and required documents. */
export function TemplatePicker({ value, onChange, templates }: Props) {
  const query = useFlowTemplates();
  const list = templates ?? query.data;
  const blank = blankDefinition(t("designer.blank.name"));
  return (
    <fieldset className="template-picker">
      <legend className="t-h3">{t("designer.templates.legend")}</legend>
      <ul className="template-list">
        <TemplateOption
          group="flow-template"
          value={BLANK_TEMPLATE_KEY}
          name={t("designer.templates.blank")}
          description={t("designer.templates.blankHint")}
          stages={blank.stages.map((stage) => stage.name)}
          documents={[]}
          checked={value === BLANK_TEMPLATE_KEY}
          onSelect={() => onChange(BLANK_TEMPLATE_KEY)}
        />
        {list?.map((template) => (
          <TemplateOption
            key={template.key}
            group="flow-template"
            value={template.key}
            name={template.name}
            description={template.description}
            stages={(template.definition.stages ?? []).map((stage) => stage.name)}
            documents={(template.definition.requirements ?? [])
              .filter((requirement) => requirement.required !== false)
              .map((requirement) => requirement.label)}
            checked={value === template.key}
            onSelect={() => onChange(template.key)}
          />
        ))}
      </ul>
      {!templates && query.isPending && <Skeleton height={72} rows={2} />}
      {!templates && query.isError && (
        <p className="field-error" role="alert">
          {t("designer.templates.loadError")}
        </p>
      )}
    </fieldset>
  );
}

/** The agent entry point is not built yet: shown disabled so the layout is final. */
export function AssistantTeaser() {
  return (
    <div className="assistant-teaser">
      <Button disabled>{t("designer.assistant.label")}</Button>
      <StatusBadge kind="flow" value="draft" tone="neutral" label={t("common.comingSoon")} />
    </div>
  );
}
