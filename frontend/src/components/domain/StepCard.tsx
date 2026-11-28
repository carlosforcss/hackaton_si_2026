import {
  CircleAlert,
  Camera,
  ExternalLink,
  FileUp,
  ListChecks,
  PenLine,
  ShieldCheck,
  TextCursorInput,
  type LucideIcon,
} from "lucide-react";
import { forwardRef, type CSSProperties, type HTMLAttributes, type KeyboardEvent, type ReactNode } from "react";
import { t, tEnum } from "../../i18n";
import type { CaseStep, StepKind, StepStatus } from "../../lib/cases";
import { Chip, Icon, StatusBadge } from "../ui";

export const KIND_ICON: Record<StepKind, LucideIcon> = {
  form: TextCursorInput,
  document_upload: FileUp,
  photo_capture: Camera,
  e_signature: PenLine,
  approval: ShieldCheck,
  external_action: ExternalLink,
  checklist: ListChecks,
};

/** Human label for a step assignee (case or definition shape); roles are free text, so unknown ones render as typed. */
export function assigneeLabel(
  assignee: { type: string; role?: string | null; name?: string | null } | undefined,
  partyRoleLabels?: Record<string, string>,
): string {
  if (!assignee) return t("stepcard.assignee.none");
  if (assignee.name) return assignee.name;
  if (assignee.type === "manager") return t("stepcard.assignee.manager");
  if (!assignee.role) return t("stepcard.assignee.none");
  if (assignee.type === "party_role" && partyRoleLabels?.[assignee.role]) return partyRoleLabels[assignee.role];
  return tEnum("stepcard.role", assignee.role);
}

export type StepCardProps = {
  name: string;
  kind: StepKind;
  assignee?: string;
  /** Labels of the required documents this step fulfills. */
  fulfills?: string[];
  needsReview?: boolean;
  selected?: boolean;
  /** Red marker for steps with validation observations (designer). */
  hasError?: boolean;
  status?: StepStatus;
  onSelect?: () => void;
  id?: string;
  /** Expanded content in the case console. */
  children?: ReactNode;
  /** Trailing controls (menu, expand toggle). */
  actions?: ReactNode;
  className?: string;
  style?: CSSProperties;
} & Omit<HTMLAttributes<HTMLDivElement>, "children" | "className" | "style" | "id">;

/** Step of a flow: kind icon, name, assignee, fulfilled-document chips and review flag. Selected = 2 px brand border. */
export const StepCard = forwardRef<HTMLDivElement, StepCardProps>(function StepCard(
  { name, kind, assignee, fulfills, needsReview, selected, hasError, status, onSelect, id, children, actions, className, style, onKeyDown, onClick, ...rest },
  ref,
) {
  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    onKeyDown?.(event);
    if (event.defaultPrevented || !onSelect || event.target !== event.currentTarget) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect();
    }
  }
  const interactive = onSelect !== undefined;
  const classes = ["step-card", selected && "step-card-selected", hasError && "step-card-error", interactive && "step-card-interactive", className]
    .filter(Boolean)
    .join(" ");
  return (
    <div
      {...rest}
      ref={ref}
      id={id}
      style={style}
      className={classes}
      role={interactive ? "button" : rest.role}
      tabIndex={rest.tabIndex ?? 0}
      aria-pressed={interactive && selected !== undefined ? selected : undefined}
      onKeyDown={handleKeyDown}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented || !onSelect) return;
        if (!(event.target as HTMLElement).closest("button, a, input, select, textarea, label")) onSelect();
      }}
    >
      <div className="step-card-main">
        <span className="step-card-icon" aria-hidden="true">
          <Icon icon={KIND_ICON[kind]} />
        </span>
        <div className="step-card-body">
          <div className="step-card-title">
            <span className="t-ui step-card-name">{name}</span>
            {hasError && <Icon icon={CircleAlert} label={t("stepcard.hasError")} className="step-card-error-icon" />}
          </div>
          <p className="t-small ink-2">
            {assignee ? t("stepcard.kindAssignee", { kind: tEnum("kind", kind), assignee }) : tEnum("kind", kind)}
          </p>
          {(fulfills?.length || needsReview) && (
            <ul className="step-card-chips" aria-label={fulfills?.length ? t("stepcard.fulfills") : undefined}>
              {fulfills?.map((label) => (
                <li key={label}>
                  <Chip>{label}</Chip>
                </li>
              ))}
              {needsReview && (
                <li>
                  <Chip>{t("stepcard.needsReview")}</Chip>
                </li>
              )}
            </ul>
          )}
        </div>
        <div className="step-card-side">
          {status && <StatusBadge kind="step" value={status} />}
          {actions}
        </div>
      </div>
      {children && <div className="step-card-expanded">{children}</div>}
    </div>
  );
});

/** Props for a case step, resolved with the case's party-role labels. */
export function caseStepCardProps(step: CaseStep, docLabels: Record<string, string>, partyRoleLabels?: Record<string, string>) {
  return {
    name: step.name,
    kind: step.kind,
    status: step.status,
    assignee: assigneeLabel(step.assignee, partyRoleLabels),
    fulfills: (step.config.fulfills ?? []).map((key) => docLabels[key] ?? key),
    needsReview: step.requires_review,
  } satisfies Partial<StepCardProps>;
}
