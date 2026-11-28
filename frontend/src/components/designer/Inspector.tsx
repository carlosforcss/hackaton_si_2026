import { Trash2 } from "lucide-react";
import { forwardRef, useMemo } from "react";
import { t, tEnum } from "../../i18n";
import type { PartyRole } from "../../lib/cases";
import { CATEGORIES, FIELD_TYPES, stepsCapturing, stepsFulfilling, type FlowDefinition, type FlowField, type FlowStep, type Requirement } from "../../lib/definition";
import type { DesignerAction } from "../../lib/designerReducer";
import type { DocumentType } from "../../lib/documentTypes";
import type { Member } from "../../lib/users";
import { Button, Check, Combobox, Field, Input, SegmentedControl, Select, Textarea } from "../ui";
import { CheckList, JsonField, NumberInput, StringList } from "./controls";
import type { Selection } from "./selection";
import { StepConfigForm } from "./StepConfigForm";

type Props = {
  definition: FlowDefinition;
  selection: Selection;
  dispatch: (action: DesignerAction) => void;
  readOnly: boolean;
  onSelect: (selection: Selection) => void;
  onRemove: (action: DesignerAction, title: string) => void;
  documentTypes: DocumentType[];
  users: Member[];
};

type SectionProps = Omit<Props, "selection" | "onSelect">;

const KINDS: PartyRole["kinds"] = ["individual", "legal_entity"];
const END = Number.MAX_SAFE_INTEGER;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="designer-inspector-section stack-3">
      <h3 className="t-h3">{title}</h3>
      {children}
    </section>
  );
}

function FlowInspector({ definition, dispatch, readOnly }: SectionProps) {
  return (
    <div className="stack-4">
      <Section title={t("designer.inspector.flow")}>
        <Field label={t("designer.inspector.name")} required>
          {(props) => (
            <Input {...props} value={definition.name} disabled={readOnly} onChange={(event) => dispatch({ type: "setMeta", meta: { name: event.target.value } })} />
          )}
        </Field>
        <Field label={t("designer.inspector.category")} required>
          {(props) => (
            <Select {...props} value={definition.category} disabled={readOnly} onChange={(event) => dispatch({ type: "setMeta", meta: { category: event.target.value } })}>
              {CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {tEnum("designer.category", category)}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={t("designer.inspector.description")} required={false}>
          {(props) => (
            <Textarea
              {...props}
              rows={3}
              value={definition.description ?? ""}
              disabled={readOnly}
              onChange={(event) => dispatch({ type: "setMeta", meta: { description: event.target.value || undefined } })}
            />
          )}
        </Field>
        <Field label={t("designer.inspector.sla")} required={false} helper={t("designer.inspector.slaHelp")}>
          {(props) => (
            <NumberInput {...props} value={definition.sla_days} disabled={readOnly} onChange={(value) => dispatch({ type: "setMeta", meta: { sla_days: value } })} />
          )}
        </Field>
      </Section>
      <p className="t-small ink-2">{t("designer.inspector.hint")}</p>
    </div>
  );
}

function StepInspector({ step, definition, dispatch, readOnly, onRemove, users }: SectionProps & { step: FlowStep }) {
  const update = (patch: Partial<Omit<FlowStep, "key">>) => dispatch({ type: "updateStep", key: step.key, patch });
  const setConfig = (patch: Record<string, unknown>) => {
    const config = { ...step.config, ...patch };
    for (const key of Object.keys(config)) if (config[key] === undefined) delete config[key];
    update({ config });
  };
  const roleOptions = useMemo(() => {
    const names = new Set<string>();
    for (const user of users) for (const role of user.roles) names.add(role);
    for (const other of definition.steps) {
      if (other.assignee?.type === "role" && other.assignee.role) names.add(other.assignee.role);
      if (other.review?.role) names.add(other.review.role);
    }
    return [...names].sort().map((role) => ({ value: role, label: tEnum("stepcard.role", role) }));
  }, [users, definition.steps]);
  const assignee = step.assignee ?? { type: "manager" as const };
  const others = definition.steps.filter((other) => other.key !== step.key);

  return (
    <div className="stack-4">
      <Section title={t("designer.inspector.step", { kind: tEnum("kind", step.kind) })}>
        <Field label={t("designer.inspector.name")} required>
          {(props) => <Input {...props} value={step.name} disabled={readOnly} onChange={(event) => update({ name: event.target.value })} />}
        </Field>
        <Field label={t("designer.inspector.stepDescription")} required={false} helper={t("designer.inspector.stepDescriptionHelp")}>
          {(props) => (
            <Textarea {...props} rows={2} value={step.description ?? ""} disabled={readOnly} onChange={(event) => update({ description: event.target.value || undefined })} />
          )}
        </Field>
        <Field label={t("designer.inspector.key")} helper={t("designer.inspector.keyHelp")}>
          {(props) => <Input {...props} className="mono" value={step.key} readOnly disabled />}
        </Field>
        <Field label={t("designer.inspector.stage")}>
          {(props) => (
            <Select
              {...props}
              value={step.stage ?? ""}
              disabled={readOnly}
              onChange={(event) => dispatch({ type: "moveStep", key: step.key, toStage: event.target.value || undefined, toIndex: END })}
            >
              <option value="">{t("designer.canvas.noStage")}</option>
              {definition.stages.map((stage) => (
                <option key={stage.key} value={stage.key}>
                  {stage.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <CheckList
          legend={t("designer.inspector.dependsOn")}
          options={others.map((other) => ({ value: other.key, label: other.name || other.key }))}
          values={step.depends_on ?? []}
          onChange={(next) => update({ depends_on: next.length ? next : undefined })}
          empty={t("designer.inspector.noOtherSteps")}
          disabled={readOnly}
        />
      </Section>

      <Section title={t("designer.inspector.responsibility")}>
        <Field label={t("designer.inspector.assignee")}>
          {(props) => (
            <Select
              {...props}
              value={assignee.type}
              disabled={readOnly}
              onChange={(event) => {
                const type = event.target.value;
                if (type === "manager") update({ assignee: { type: "manager" } });
                else if (type === "role") update({ assignee: { type: "role", role: "" } });
                else update({ assignee: { type: "party_role", role: definition.party_roles[0]?.role ?? "" } });
              }}
            >
              <option value="manager">{t("designer.assignee.manager")}</option>
              <option value="role">{t("designer.assignee.role")}</option>
              <option value="party_role">{t("designer.assignee.party_role")}</option>
            </Select>
          )}
        </Field>
        {assignee.type === "role" && (
          <Field label={t("designer.inspector.role")} helper={t("designer.inspector.roleHelp")}>
            {(props) => (
              <Combobox
                id={props.id}
                aria-describedby={props["aria-describedby"]}
                value={assignee.role}
                freeText
                options={roleOptions}
                placeholder={t("designer.cfg.choose")}
                onValueChange={(role) => !readOnly && update({ assignee: { type: "role", role } })}
              />
            )}
          </Field>
        )}
        {assignee.type === "party_role" && (
          <Field label={t("designer.inspector.partyRole")}>
            {(props) => (
              <Select {...props} value={assignee.role} disabled={readOnly} onChange={(event) => update({ assignee: { type: "party_role", role: event.target.value } })}>
                <option value="">{t("designer.cfg.choose")}</option>
                {definition.party_roles.map((role) => (
                  <option key={role.role} value={role.role}>
                    {role.label || role.role}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        <Check
          label={t("designer.inspector.review")}
          disabled={readOnly}
          checked={step.review?.required === true}
          onChange={(event) => update({ review: event.target.checked ? { ...step.review, required: true } : undefined })}
        />
        {step.review?.required === true && (
          <Field label={t("designer.inspector.reviewRole")} required={false}>
            {(props) => (
              <Combobox
                id={props.id}
                aria-describedby={props["aria-describedby"]}
                value={step.review?.role ?? ""}
                freeText
                options={roleOptions}
                placeholder={t("designer.cfg.choose")}
                onValueChange={(role) => !readOnly && update({ review: { required: true, role: role || undefined } })}
              />
            )}
          </Field>
        )}
        <Field label={t("designer.inspector.due")} required={false} helper={t("designer.inspector.dueHelp")}>
          {(props) => <NumberInput {...props} value={step.due_in_days} disabled={readOnly} onChange={(value) => update({ due_in_days: value })} />}
        </Field>
        <JsonField label={t("designer.inspector.when")} helper={t("designer.inspector.whenHelp")} value={step.when} disabled={readOnly} onChange={(when) => update({ when })} />
      </Section>

      <Section title={t("designer.inspector.config")}>
        <StepConfigForm step={step} definition={definition} readOnly={readOnly} setConfig={setConfig} />
      </Section>

      {!readOnly && (
        <Button
          variant="danger"
          icon={Trash2}
          onClick={() => onRemove({ type: "removeStep", key: step.key }, t("designer.toast.stepRemoved", { name: step.name }))}
        >
          {t("designer.inspector.removeStep")}
        </Button>
      )}
    </div>
  );
}

function RequirementInspector({
  requirement,
  definition,
  dispatch,
  readOnly,
  onRemove,
  documentTypes,
  onSelect,
}: SectionProps & { requirement: Requirement; onSelect: Props["onSelect"] }) {
  const update = (patch: Partial<Omit<Requirement, "key">>) => dispatch({ type: "updateRequirement", key: requirement.key, patch });
  const choices = documentTypes.filter((type) => type.archived_at === null || type.key === requirement.document_type);
  const fulfilledBy = stepsFulfilling(definition, requirement.key);
  const primary = definition.party_roles.find((role) => role.primary)?.role ?? definition.party_roles[0]?.role;
  return (
    <div className="stack-4">
      <Section title={t("designer.inspector.requirement")}>
        <Field label={t("designer.inspector.label")} required>
          {(props) => <Input {...props} value={requirement.label} disabled={readOnly} onChange={(event) => update({ label: event.target.value })} />}
        </Field>
        <Field label={t("designer.inspector.key")} helper={t("designer.inspector.keyHelp")}>
          {(props) => <Input {...props} className="mono" value={requirement.key} readOnly disabled />}
        </Field>
        <Field label={t("designer.inspector.documentType")} required>
          {(props) => (
            <Select
              {...props}
              value={requirement.document_type}
              disabled={readOnly}
              onChange={(event) => {
                const type = documentTypes.find((candidate) => candidate.key === event.target.value);
                update({
                  document_type: event.target.value,
                  about_role: type?.ownership === "party" ? (requirement.about_role ?? primary) : undefined,
                });
              }}
            >
              <option value="">{t("designer.cfg.choose")}</option>
              {choices.map((type) => (
                <option key={type.key} value={type.key}>
                  {type.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={t("designer.inspector.owner")} helper={t("designer.inspector.ownerHelp")}>
          {(props) => (
            <Select {...props} value={requirement.about_role ?? ""} disabled={readOnly} onChange={(event) => update({ about_role: event.target.value || undefined })}>
              <option value="">{t("designer.inspector.ownerCase")}</option>
              {definition.party_roles.map((role) => (
                <option key={role.role} value={role.role}>
                  {role.label || role.role}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Check
          label={t("designer.inspector.requiredDoc")}
          disabled={readOnly}
          checked={requirement.required !== false}
          onChange={(event) => update({ required: event.target.checked ? undefined : false })}
        />
        <Field label={t("designer.inspector.maxAge")} required={false} helper={t("designer.inspector.maxAgeHelp")}>
          {(props) => <NumberInput {...props} value={requirement.max_age_days} disabled={readOnly} onChange={(value) => update({ max_age_days: value })} />}
        </Field>
        <JsonField label={t("designer.inspector.when")} helper={t("designer.inspector.whenDocHelp")} value={requirement.when} disabled={readOnly} onChange={(when) => update({ when })} />
      </Section>
      <Section title={t("designer.inspector.fulfilledBy")}>
        {fulfilledBy.length === 0 ? (
          <p className="designer-warning t-small">{t("designer.docs.unfulfilled")}</p>
        ) : (
          <ul className="stack-2">
            {fulfilledBy.map((step) => (
              <li key={step.key}>
                <Button variant="link" onClick={() => onSelect({ type: "step", key: step.key })}>
                  {step.name || step.key}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Section>
      {!readOnly && (
        <Button
          variant="danger"
          icon={Trash2}
          onClick={() => onRemove({ type: "removeRequirement", key: requirement.key }, t("designer.toast.requirementRemoved", { name: requirement.label }))}
        >
          {t("designer.inspector.removeRequirement")}
        </Button>
      )}
    </div>
  );
}

function FieldInspector({ field, definition, dispatch, readOnly, onRemove }: SectionProps & { field: FlowField }) {
  const update = (patch: Partial<Omit<FlowField, "key">>) => dispatch({ type: "updateField", key: field.key, patch });
  const sources = field.sources ?? [];
  const requirementSources = sources.flatMap((source) => (source.requirement ? [source.requirement] : []));
  const capturedBy = stepsCapturing(definition, field.key);
  return (
    <div className="stack-4">
      <Section title={t("designer.inspector.field")}>
        <Field label={t("designer.inspector.label")} required>
          {(props) => <Input {...props} value={field.label} disabled={readOnly} onChange={(event) => update({ label: event.target.value })} />}
        </Field>
        <Field label={t("designer.inspector.key")} helper={t("designer.inspector.keyHelp")}>
          {(props) => <Input {...props} className="mono" value={field.key} readOnly disabled />}
        </Field>
        <Field label={t("designer.inspector.fieldType")}>
          {(props) => (
            <Select
              {...props}
              value={field.type}
              disabled={readOnly}
              onChange={(event) => update({ type: event.target.value, options: event.target.value === "enum" ? (field.options ?? []) : undefined })}
            >
              {FIELD_TYPES.map((type) => (
                <option key={type} value={type}>
                  {tEnum("designer.fieldType", type)}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {field.type === "enum" && (
          <StringList
            legend={t("designer.inspector.options")}
            values={field.options ?? []}
            onChange={(options) => update({ options })}
            addLabel={t("designer.inspector.addOption")}
            itemLabel={(index) => t("designer.inspector.option", { n: index })}
            disabled={readOnly}
          />
        )}
        <Check label={t("designer.inspector.requiredField")} disabled={readOnly} checked={field.required === true} onChange={(event) => update({ required: event.target.checked || undefined })} />
        <Check label={t("designer.inspector.filterable")} disabled={readOnly} checked={field.filterable === true} onChange={(event) => update({ filterable: event.target.checked || undefined })} />
      </Section>
      <Section title={t("designer.inspector.sources")}>
        <CheckList
          legend={t("designer.inspector.sourcesLegend")}
          options={definition.requirements.map((requirement) => ({ value: requirement.key, label: requirement.label || requirement.key }))}
          values={requirementSources}
          onChange={(next) => {
            const kept = sources.filter((source) => !source.requirement || next.includes(source.requirement));
            const added = next.filter((key) => !requirementSources.includes(key)).map((requirement) => ({ requirement }));
            const merged = [...kept, ...added];
            update({ sources: merged.length ? merged : undefined });
          }}
          empty={t("designer.cfg.noRequirements")}
          disabled={readOnly}
        />
        <p className="t-small ink-2">
          {requirementSources.length === 0 && capturedBy.length === 0
            ? t("designer.fields.atOpening")
            : capturedBy.length
              ? t("designer.fields.capturedIn", { steps: capturedBy.map((step) => step.name || step.key).join(", ") })
              : t("designer.fields.sourcesCount", { n: requirementSources.length })}
        </p>
        <div className="stack-2">
          <span className="field-label">{t("designer.inspector.onConflict")}</span>
          <SegmentedControl
            label={t("designer.inspector.onConflict")}
            value={field.on_conflict ?? "flag"}
            disabled={readOnly}
            onValueChange={(on_conflict) => update({ on_conflict })}
            options={[
              { value: "block", label: t("designer.conflict.block") },
              { value: "flag", label: t("designer.conflict.flag") },
            ]}
          />
          <p className="field-helper">{t("designer.inspector.onConflictHelp")}</p>
        </div>
      </Section>
      {!readOnly && (
        <Button
          variant="danger"
          icon={Trash2}
          onClick={() => onRemove({ type: "removeField", key: field.key }, t("designer.toast.fieldRemoved", { name: field.label }))}
        >
          {t("designer.inspector.removeField")}
        </Button>
      )}
    </div>
  );
}

function RoleInspector({ role, definition, dispatch, readOnly }: SectionProps & { role: PartyRole }) {
  const update = (patch: Partial<PartyRole>) =>
    dispatch({
      type: "setPartyRoles",
      roles: definition.party_roles.map((current) => {
        if (current.role === role.role) return { ...current, ...patch };
        return patch.primary ? { ...current, primary: undefined } : current;
      }),
    });
  const remove = () => dispatch({ type: "setPartyRoles", roles: definition.party_roles.filter((current) => current.role !== role.role) });
  return (
    <div className="stack-4">
      <Section title={t("designer.inspector.role")}>
        <Field label={t("designer.inspector.label")} required>
          {(props) => <Input {...props} value={role.label} disabled={readOnly} onChange={(event) => update({ label: event.target.value })} />}
        </Field>
        <Field label={t("designer.inspector.key")} helper={t("designer.inspector.keyHelp")}>
          {(props) => <Input {...props} className="mono" value={role.role} readOnly disabled />}
        </Field>
        <CheckList
          legend={t("designer.inspector.kinds")}
          options={KINDS.map((kind) => ({ value: kind, label: tEnum("designer.partyKind", kind) }))}
          values={role.kinds}
          onChange={(kinds) => update({ kinds })}
          disabled={readOnly}
        />
        <Check
          label={role.primary ? t("designer.inspector.isPrimary") : t("designer.inspector.makePrimary")}
          disabled={readOnly || role.primary === true}
          checked={role.primary === true}
          onChange={(event) => event.target.checked && update({ primary: true })}
        />
        <Field label={t("designer.inspector.min")} required={false} helper={t("designer.inspector.minHelp")}>
          {(props) => <NumberInput {...props} min={0} value={role.min} disabled={readOnly} onChange={(value) => update({ min: value })} />}
        </Field>
        <Field label={t("designer.inspector.max")} required={false}>
          {(props) => <NumberInput {...props} value={role.max} disabled={readOnly} onChange={(value) => update({ max: value })} />}
        </Field>
      </Section>
      {!readOnly && (
        <Button variant="danger" icon={Trash2} onClick={remove}>
          {t("designer.inspector.removeRole")}
        </Button>
      )}
    </div>
  );
}

/** Right panel: edits the selected step, document, field or party role; the flow itself when nothing is selected. */
export const Inspector = forwardRef<HTMLElement, Props>(function Inspector({ selection, onSelect, ...shared }, ref) {
  const { definition } = shared;
  let body: React.ReactNode;
  const step = selection?.type === "step" ? definition.steps.find((candidate) => candidate.key === selection.key) : undefined;
  const requirement = selection?.type === "requirement" ? definition.requirements.find((candidate) => candidate.key === selection.key) : undefined;
  const field = selection?.type === "field" ? definition.fields.find((candidate) => candidate.key === selection.key) : undefined;
  const role = selection?.type === "role" ? definition.party_roles.find((candidate) => candidate.role === selection.key) : undefined;
  if (step) body = <StepInspector key={`step:${step.key}`} {...shared} step={step} />;
  else if (requirement) body = <RequirementInspector key={`req:${requirement.key}`} {...shared} requirement={requirement} onSelect={onSelect} />;
  else if (field) body = <FieldInspector key={`field:${field.key}`} {...shared} field={field} />;
  else if (role) body = <RoleInspector key={`role:${role.role}`} {...shared} role={role} />;
  else body = <FlowInspector {...shared} />;
  return (
    <aside ref={ref} className="designer-inspector" tabIndex={-1} aria-label={t("designer.inspector.region")}>
      {body}
    </aside>
  );
});
