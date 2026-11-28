import { useDraggable } from "@dnd-kit/core";
import { Plus } from "lucide-react";
import type { ReactNode } from "react";
import { t, tEnum } from "../../i18n";
import type { StepKind } from "../../lib/cases";
import {
  STEP_KINDS,
  stepsCapturing,
  stepsFulfilling,
  type FlowDefinition,
} from "../../lib/definition";
import { slugKey, type DesignerAction } from "../../lib/designerReducer";
import type { DocumentType } from "../../lib/documentTypes";
import { KIND_ICON } from "../domain/StepCard";
import { Button, Chip, Icon, Tabs } from "../ui";
import type { RailTab, Selection } from "./selection";

type Props = {
  definition: FlowDefinition;
  tab: RailTab;
  onTabChange: (tab: RailTab) => void;
  selection: Selection;
  onSelect: (selection: Selection) => void;
  dispatch: (action: DesignerAction) => void;
  onAddStep: (kind: StepKind) => void;
  readOnly: boolean;
  documentTypes: DocumentType[];
  /** Keys with validation observations, per element kind. */
  errorKeys: { requirement: Set<string>; field: Set<string> };
  partyRoleErrors: boolean;
};

function LibraryItem({ kind, readOnly, onAdd }: { kind: StepKind; readOnly: boolean; onAdd: () => void }) {
  const drag = useDraggable({ id: `lib:${kind}`, data: { type: "library", kind }, disabled: readOnly });
  return (
    <li
      ref={drag.setNodeRef}
      className={`designer-library-item ${drag.isDragging ? "designer-library-dragging" : ""}`}
      {...drag.listeners}
    >
      <span className="designer-library-icon" aria-hidden="true">
        <Icon icon={KIND_ICON[kind]} />
      </span>
      <div className="designer-library-text">
        <span className="t-ui">{tEnum("kind", kind)}</span>
        <span className="t-small ink-2">{tEnum("designer.kindDesc", kind)}</span>
      </div>
      {!readOnly && (
        <Button variant="secondary" size="compact" onClick={onAdd} aria-label={t("designer.library.addKind", { kind: tEnum("kind", kind) })}>
          {t("designer.library.add")}
        </Button>
      )}
    </li>
  );
}

function RailRow({ selected, error, onClick, children }: { selected: boolean; error?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <li>
      <button
        type="button"
        className={`designer-rail-row ${selected ? "designer-rail-row-selected" : ""} ${error ? "designer-rail-row-error" : ""}`}
        aria-pressed={selected}
        onClick={onClick}
      >
        {children}
      </button>
    </li>
  );
}

export function LeftRail({
  definition,
  tab,
  onTabChange,
  selection,
  onSelect,
  dispatch,
  onAddStep,
  readOnly,
  documentTypes,
  errorKeys,
  partyRoleErrors,
}: Props) {
  const typeNames = new Map(documentTypes.map((type) => [type.key, type.name]));
  const roleLabels = new Map(definition.party_roles.map((role) => [role.role, role.label || role.role]));
  const selectedKey = (type: NonNullable<Selection>["type"]) => (selection?.type === type ? selection.key : null);

  function addRequirement() {
    const type = documentTypes.find((candidate) => candidate.archived_at === null);
    if (!type) return;
    const label = type.name;
    const primary = definition.party_roles.find((role) => role.primary)?.role ?? definition.party_roles[0]?.role;
    dispatch({
      type: "addRequirement",
      requirement: { label, document_type: type.key, about_role: type.ownership === "party" ? primary : undefined },
    });
    onSelect({ type: "requirement", key: slugKey(label, definition.requirements.map((requirement) => requirement.key)) });
  }

  function addField() {
    const label = t("designer.fields.newLabel", { n: definition.fields.length + 1 });
    dispatch({ type: "addField", field: { label, type: "text" } });
    onSelect({ type: "field", key: slugKey(label, definition.fields.map((field) => field.key)) });
  }

  function addRole() {
    const label = t("designer.roles.newLabel", { n: definition.party_roles.length + 1 });
    const key = slugKey(label, definition.party_roles.map((role) => role.role));
    dispatch({
      type: "setPartyRoles",
      roles: [...definition.party_roles, { role: key, label, kinds: ["individual", "legal_entity"], primary: definition.party_roles.length === 0 || undefined }],
    });
    onSelect({ type: "role", key });
  }

  const steps = (
    <div className="stack-3">
      <p className="t-small ink-2">{t("designer.library.hint")}</p>
      <ul className="designer-library">
        {STEP_KINDS.map((kind) => (
          <LibraryItem key={kind} kind={kind} readOnly={readOnly} onAdd={() => onAddStep(kind)} />
        ))}
      </ul>
    </div>
  );

  const documents = (
    <div className="stack-3">
      {definition.requirements.length === 0 && <p className="t-small ink-2">{t("designer.docs.empty")}</p>}
      <ul className="designer-rail-list">
        {definition.requirements.map((requirement) => {
          const fulfilledBy = stepsFulfilling(definition, requirement.key);
          return (
            <RailRow
              key={requirement.key}
              selected={selectedKey("requirement") === requirement.key}
              error={errorKeys.requirement.has(requirement.key)}
              onClick={() => onSelect({ type: "requirement", key: requirement.key })}
            >
              <span className="t-ui">{requirement.label || requirement.key}</span>
              <span className="t-small ink-2">
                {t("designer.docs.meta", {
                  type: typeNames.get(requirement.document_type) ?? requirement.document_type ?? t("common.dash"),
                  owner: requirement.about_role ? (roleLabels.get(requirement.about_role) ?? requirement.about_role) : t("designer.inspector.ownerCase"),
                })}
              </span>
              {fulfilledBy.length ? (
                <span className="designer-rail-chips">
                  {fulfilledBy.map((step) => (
                    <Chip key={step.key}>{step.name || step.key}</Chip>
                  ))}
                </span>
              ) : (
                <span className="designer-warning t-small">{t("designer.docs.unfulfilled")}</span>
              )}
            </RailRow>
          );
        })}
      </ul>
      {!readOnly && (
        <Button icon={Plus} onClick={addRequirement} disabled={documentTypes.length === 0}>
          {t("designer.docs.add")}
        </Button>
      )}
    </div>
  );

  const fields = (
    <div className="stack-3">
      {definition.fields.length === 0 && <p className="t-small ink-2">{t("designer.fields.empty")}</p>}
      <ul className="designer-rail-list">
        {definition.fields.map((field) => {
          const sourceLabels = (field.sources ?? []).flatMap((source) =>
            source.requirement
              ? [definition.requirements.find((requirement) => requirement.key === source.requirement)?.label ?? source.requirement]
              : source.integration
                ? [source.integration]
                : [],
          );
          const capturedBy = stepsCapturing(definition, field.key);
          return (
            <RailRow
              key={field.key}
              selected={selectedKey("field") === field.key}
              error={errorKeys.field.has(field.key)}
              onClick={() => onSelect({ type: "field", key: field.key })}
            >
              <span className="t-ui">{field.label || field.key}</span>
              <span className="t-small ink-2">{tEnum("designer.fieldType", field.type)}</span>
              {sourceLabels.length > 0 ? (
                <span className="designer-rail-chips">
                  {sourceLabels.map((label) => (
                    <Chip key={label}>{label}</Chip>
                  ))}
                </span>
              ) : (
                <span className="t-small ink-3">
                  {capturedBy.length
                    ? t("designer.fields.capturedIn", { steps: capturedBy.map((step) => step.name || step.key).join(", ") })
                    : t("designer.fields.atOpening")}
                </span>
              )}
              {field.on_conflict === "block" && sourceLabels.length > 1 && <span className="t-small ink-2">{t("designer.conflict.block")}</span>}
            </RailRow>
          );
        })}
      </ul>
      {!readOnly && (
        <Button icon={Plus} onClick={addField}>
          {t("designer.fields.add")}
        </Button>
      )}
    </div>
  );

  const roles = (
    <div className="stack-3">
      {partyRoleErrors && <p className="designer-warning t-small">{t("designer.roles.observations")}</p>}
      <ul className="designer-rail-list">
        {definition.party_roles.map((role) => (
          <RailRow key={role.role} selected={selectedKey("role") === role.role} onClick={() => onSelect({ type: "role", key: role.role })}>
            <span className="t-ui">
              {role.label || role.role} {role.primary && <Chip>{t("designer.roles.primary")}</Chip>}
            </span>
            <span className="t-small ink-2">
              {role.kinds.map((kind) => tEnum("designer.partyKind", kind)).join(", ")}
            </span>
            <span className="t-small ink-3">
              {t("designer.roles.range", { min: role.min ?? 1, max: role.max ?? t("designer.roles.unlimited") })}
            </span>
          </RailRow>
        ))}
      </ul>
      {!readOnly && (
        <Button icon={Plus} onClick={addRole}>
          {t("designer.roles.add")}
        </Button>
      )}
    </div>
  );

  return (
    <div className="designer-rail">
      <Tabs
        label={t("designer.rail.label")}
        value={tab}
        onValueChange={(value) => onTabChange(value as RailTab)}
        items={[
          { value: "steps", label: t("designer.rail.steps"), content: steps },
          { value: "documents", label: t("designer.rail.documents"), content: documents, count: definition.requirements.length },
          { value: "fields", label: t("designer.rail.fields"), content: fields, count: definition.fields.length },
          { value: "roles", label: t("designer.rail.roles"), content: roles, count: definition.party_roles.length },
        ]}
      />
    </div>
  );
}
