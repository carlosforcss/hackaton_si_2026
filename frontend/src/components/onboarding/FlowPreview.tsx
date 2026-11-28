import { t } from "../../i18n";
import { useFlowTemplates } from "../designer/TemplatePicker";
import { useProgress } from "../../mocks/onboarding";
import { Skeleton } from "../ui";
import { flowSpecFor } from "./flowSpec";

/** Stages and required documents of the chosen template. */
export function FlowPreview({ userId }: { userId: number }) {
  const { template } = useProgress(userId);
  const templates = useFlowTemplates();

  if (!template) return <p className="ink-2">{t("onboarding.flujo.previewEmpty")}</p>;
  if (templates.isPending) return <Skeleton rows={6} height={20} />;
  const spec = flowSpecFor(template, templates.data);
  if (!spec) return <p className="ink-2">{t("onboarding.flujo.previewEmpty")}</p>;

  const documents = spec.definition.requirements.filter((requirement) => requirement.required !== false);
  return (
    <>
      <p className="onb-preview-label">{t("onboarding.flujo.previewTitle")}</p>
      <h3 className="t-h2 serif">{spec.name}</h3>
      <section className="onb-group">
        <h3 className="t-h3">{t("onboarding.flujo.stages")}</h3>
        <ol className="onb-stage-list">
          {spec.definition.stages.map((stage) => (
            <li key={stage.key}>{stage.name}</li>
          ))}
        </ol>
      </section>
      <section className="onb-group">
        <h3 className="t-h3">{t("onboarding.flujo.documents")}</h3>
        {documents.length === 0 ? (
          <p className="ink-2">{t("onboarding.flujo.noDocuments")}</p>
        ) : (
          <ul>
            {documents.map((requirement) => (
              <li key={requirement.key}>{requirement.label}</li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
