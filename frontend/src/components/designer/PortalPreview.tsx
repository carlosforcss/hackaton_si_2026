import { t } from "../../i18n";
import type { CaseDetail } from "../../lib/cases";
import type { FlowDefinition } from "../../lib/definition";

type Props = { state: CaseDetail; definition: FlowDefinition; role: string };

/**
 * What the external participant with `role` would see: only their documents and tasks, in plain words
 * (never "paso" or "etapa"). Self-contained until the shared portal components can be embedded here.
 */
export function PortalPreview({ state, definition, role }: Props) {
  const owed = definition.requirements.filter((requirement) => requirement.about_role === role);
  const statusOf = (key: string) => state.documents.find((document) => document.key === key)?.status;
  const missing = owed.filter((requirement) => requirement.required !== false && statusOf(requirement.key) !== "valid");
  const tasks = state.steps.filter((step) => step.assignee.type === "party_role" && step.assignee.role === role);

  return (
    <div className="portal-preview">
      <p className="portal-preview-org t-small">{definition.name}</p>
      <h2 className="t-h2">{t("designer.portal.title")}</h2>
      <p className="t-body-lg">
        {missing.length === 0
          ? t("designer.portal.complete")
          : missing.length === 1
            ? t("designer.portal.missingOne")
            : t("designer.portal.missingMany", { n: missing.length })}
      </p>
      {owed.length > 0 && (
        <ul className="portal-preview-list">
          {owed.map((requirement) => (
            <li key={requirement.key}>
              {statusOf(requirement.key) === "valid"
                ? t("designer.portal.have", { name: requirement.label })
                : t("designer.portal.need", { name: requirement.label })}
            </li>
          ))}
        </ul>
      )}
      <h3 className="t-h3">{t("designer.portal.tasks")}</h3>
      {tasks.length === 0 ? (
        <p className="ink-2">{t("designer.portal.noTasks")}</p>
      ) : (
        <ul className="portal-preview-list">
          {tasks.map((task) => (
            <li key={task.key}>
              <span>{task.name}</span>
              <span className="ink-2">{t(`designer.portal.task.${task.status === "completed" ? "done" : task.status === "ready" ? "ready" : "later"}`)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
