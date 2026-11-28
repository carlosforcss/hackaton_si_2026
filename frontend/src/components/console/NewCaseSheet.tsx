import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { t, tEnum } from "../../i18n";
import {
  createContact,
  createParty,
  fetchCaseTypes,
  fetchParties,
  openCase,
  type CaseType,
  type Definition,
  type FieldSpec,
  type Party,
  type PartyRole,
} from "../../lib/cases";
import { isNumericField, parseFieldValue } from "../../lib/fieldValues";
import { fetchPartyDetail } from "../../lib/parties";
import { toast } from "../../lib/toast";
import { errorText } from "../errorMessage";
import { Button, Combobox, EmptyState, Field, Input, Select, Sheet, Skeleton } from "../ui";

type PartyKind = Party["kind"];

type Choice = {
  mode: "none" | "existing" | "new";
  partyId: string;
  kind: PartyKind;
  legalName: string;
  taxId: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
};

const EMPTY: Choice = {
  mode: "none",
  partyId: "",
  kind: "legal_entity",
  legalName: "",
  taxId: "",
  contactName: "",
  contactEmail: "",
  contactPhone: "",
};

const FORM_ID = "new-case-form";
const NEW_PARTY = "__new";

/** Fields the opener must capture: nothing else will ever provide them. */
function initialFields(version: CaseType["current_version"]): FieldSpec[] {
  if (!version) return [];
  const { fields = [], steps } = version.definition;
  const handled: Record<string, true> = {};
  for (const step of steps) {
    for (const key of step.config?.captures ?? []) handled[key] = true;
    if (step.config?.reference_field) handled[step.config.reference_field] = true;
  }
  return fields.filter((field) => !field.sources?.length && !(field.key in handled));
}

/** One choice per role; the preselected party takes the primary role it fits (the titular), else the first fitting role. */
function initialChoices(definition: Definition, preset: Party | undefined): Record<string, Choice> {
  const fitting = preset ? definition.party_roles.filter((role) => role.kinds.includes(preset.kind)) : [];
  const presetRole = (fitting.find((role) => role.primary) ?? fitting[0])?.role;
  const choices: Record<string, Choice> = {};
  for (const role of definition.party_roles) {
    if (preset && role.role === presetRole) {
      choices[role.role] = { ...EMPTY, mode: "existing", partyId: preset.id, kind: preset.kind };
    } else {
      choices[role.role] = { ...EMPTY, mode: (role.min ?? 1) >= 1 ? "new" : "none", kind: role.kinds[0] };
    }
  }
  return choices;
}

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Party to preselect as titular (`?party=<id>`). */
  partyId?: string | null;
};

/** "Abrir expediente": 640 px sheet that creates the case and lands on its page. */
export function NewCaseSheet({ open, onOpenChange, partyId }: Props) {
  const [typeId, setTypeId] = useState("");
  const [title, setTitle] = useState("");
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);

  const typesQuery = useQuery({ queryKey: ["case-types"], queryFn: fetchCaseTypes, enabled: open });
  const partiesQuery = useQuery({ queryKey: ["parties", "picker"], queryFn: fetchParties, enabled: open });

  const parties = partiesQuery.data;
  const listed = partyId ? parties?.find((party) => party.id === partyId) : undefined;
  const detailQuery = useQuery({
    queryKey: ["party", partyId],
    queryFn: () => fetchPartyDetail(partyId as string),
    enabled: open && Boolean(partyId) && parties !== undefined && listed === undefined,
  });
  const preset: Party | undefined = useMemo(() => {
    if (listed) return listed;
    const detail = detailQuery.data;
    return detail ? { id: detail.id, kind: detail.kind, legal_name: detail.legal_name, tax_id: detail.tax_id, contacts: [] } : undefined;
  }, [listed, detailQuery.data]);

  const types = useMemo(() => (typesQuery.data ?? []).filter((item) => item.current_version), [typesQuery.data]);
  const type = types.find((item) => item.id === typeId);
  const definition = type?.current_version?.definition;
  const fields = useMemo(() => initialFields(type?.current_version ?? null), [type]);

  // Roles and the preselected titular are (re)computed when the flow or the preset changes, never on typing.
  const presetId = preset?.id;
  useEffect(() => {
    setChoices(definition ? initialChoices(definition, preset) : {});
  }, [definition, presetId]);

  useEffect(() => {
    if (open) return;
    setTypeId("");
    setTitle("");
    setChoices({});
    setValues({});
    setErrors({});
    setServerError(null);
  }, [open]);

  function patch(role: string, change: Partial<Choice>) {
    setChoices((current) => ({ ...current, [role]: { ...(current[role] ?? EMPTY), ...change } }));
  }

  function validate(): Record<string, string> {
    const found: Record<string, string> = {};
    if (!type) found.type = t("newCase.error.type");
    if (title.trim() === "") found.title = t("newCase.error.name");
    for (const role of definition?.party_roles ?? []) {
      const choice = choices[role.role] ?? EMPTY;
      if (choice.mode === "existing" && choice.partyId === "") found[`party.${role.role}`] = t("newCase.error.party");
      if (choice.mode === "new" && choice.legalName.trim() === "") found[`legalName.${role.role}`] = t("newCase.error.legalName");
    }
    for (const field of fields) {
      if (field.required && (values[field.key] ?? "").trim() === "") found[`field.${field.key}`] = t("newCase.error.field");
    }
    return found;
  }

  const create = useMutation({
    mutationFn: async () => {
      if (!type || !definition) throw new Error("no flow selected");
      const assigned: { party_id: string; role: string; is_primary: boolean }[] = [];
      for (const role of definition.party_roles) {
        const choice = choices[role.role];
        if (!choice || choice.mode === "none") continue;
        let id = choice.partyId;
        if (choice.mode === "new") {
          const party = await createParty({
            kind: choice.kind,
            legal_name: choice.legalName.trim(),
            tax_id: choice.taxId.trim() ? choice.taxId.trim().toUpperCase() : undefined,
          });
          id = party.id;
          // A later step may fail: keep the created party selected so retrying does not duplicate it.
          patch(role.role, { mode: "existing", partyId: party.id });
          if (choice.contactName.trim()) {
            await createContact(party.id, {
              full_name: choice.contactName.trim(),
              email: choice.contactEmail.trim() || undefined,
              phone: choice.contactPhone.trim() || undefined,
            });
          }
        }
        assigned.push({ party_id: id, role: role.role, is_primary: Boolean(role.primary) });
      }
      const attributes: Record<string, unknown> = {};
      for (const field of fields) {
        const parsed = parseFieldValue(field, values[field.key] ?? "");
        if (parsed !== undefined) attributes[field.key] = parsed;
      }
      return openCase({ case_type_id: type.id, title: title.trim(), parties: assigned, attributes });
    },
    onSuccess: (created) => {
      toast({ title: t("newCase.toast") });
      onOpenChange(false);
      window.location.assign(`/expedientes/${created.id}?nuevo=1`);
    },
    onError: (error) => setServerError(errorText(error)),
  });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setServerError(null);
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length === 0) create.mutate();
  }

  const loading = typesQuery.isLoading || partiesQuery.isLoading;
  const loadFailed = typesQuery.isError || partiesQuery.isError;

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      width={640}
      title={t("newCase.title")}
      description={t("newCase.description")}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" form={FORM_ID} variant="primary" loading={create.isPending} disabled={!definition}>
            {t("newCase.submit")}
          </Button>
        </>
      }
    >
      {loading ? (
        <Skeleton rows={4} height={36} />
      ) : loadFailed ? (
        <EmptyState
          title={t("newCase.loadError")}
          action={
            <Button
              onClick={() => {
                void typesQuery.refetch();
                void partiesQuery.refetch();
              }}
            >
              {t("common.retry")}
            </Button>
          }
        />
      ) : types.length === 0 ? (
        <EmptyState title={t("newCase.noTypes")} action={<Button href="/flujos">{t("newCase.noTypes.action")}</Button>} />
      ) : (
        <form id={FORM_ID} className="con-form" noValidate onSubmit={handleSubmit}>
          <Field label={t("newCase.type")} required error={errors.type}>
            {(control) => (
              <Combobox
                id={control.id}
                aria-describedby={control["aria-describedby"]}
                aria-invalid={control["aria-invalid"]}
                value={typeId}
                onValueChange={setTypeId}
                placeholder={t("newCase.typePlaceholder")}
                options={types.map((item) => ({ value: item.id, label: item.name }))}
              />
            )}
          </Field>

          {definition && (
            <>
              <Field label={t("newCase.name")} required error={errors.title}>
                {(control) => <Input {...control} value={title} maxLength={200} onChange={(event) => setTitle(event.target.value)} autoComplete="off" />}
              </Field>

              <h3 className="t-h3 con-section-title">{t("newCase.parties")}</h3>
              {definition.party_roles.map((role) => {
                const choice = choices[role.role] ?? EMPTY;
                const fits = (parties ?? []).filter((party) => role.kinds.includes(party.kind));
                if (preset && role.kinds.includes(preset.kind) && !fits.some((party) => party.id === preset.id)) fits.unshift(preset);
                return (
                  <PartyChoice
                    key={role.role}
                    role={role}
                    parties={fits}
                    choice={choice}
                    selectError={errors[`party.${role.role}`]}
                    nameError={errors[`legalName.${role.role}`]}
                    onChange={(change) => patch(role.role, change)}
                  />
                );
              })}

              {fields.length > 0 && <h3 className="t-h3 con-section-title">{t("newCase.attributes")}</h3>}
              {fields.map((field) => (
                <CaseFieldInput
                  key={field.key}
                  spec={field}
                  value={values[field.key] ?? ""}
                  error={errors[`field.${field.key}`]}
                  onChange={(value) => setValues((current) => ({ ...current, [field.key]: value }))}
                />
              ))}
            </>
          )}

          {serverError && (
            <p className="con-error" role="alert">
              {serverError}
            </p>
          )}
        </form>
      )}
    </Sheet>
  );
}

function PartyChoice({
  role,
  parties,
  choice,
  selectError,
  nameError,
  onChange,
}: {
  role: PartyRole;
  parties: Party[];
  choice: Choice;
  selectError?: string;
  nameError?: string;
  onChange: (change: Partial<Choice>) => void;
}) {
  const required = (role.min ?? 1) >= 1;
  const kinds = role.kinds.map((kind) => tEnum("newCase.party.kind", kind)).join(t("newCase.party.or"));
  return (
    <fieldset className="con-fieldset">
      <legend className="con-legend">
        {role.label}{" "}
        <span className="con-legend-meta">
          {required ? t("newCase.party.required") : t("newCase.party.optional")}
        </span>
      </legend>
      <Field label={t("newCase.party.existing")} helper={t("newCase.party.accepts", { kinds })} error={selectError}>
        {(control) => (
          <Combobox
            id={control.id}
            aria-describedby={control["aria-describedby"]}
            aria-invalid={control["aria-invalid"]}
            placeholder={t("newCase.party.choose")}
            value={choice.mode === "existing" ? choice.partyId : choice.mode === "new" ? NEW_PARTY : ""}
            onValueChange={(value) => {
              if (value === "") onChange({ mode: "none", partyId: "" });
              else if (value === NEW_PARTY) onChange({ mode: "new", partyId: "" });
              else onChange({ mode: "existing", partyId: value });
            }}
            options={[
              ...(required ? [] : [{ value: "", label: t("newCase.party.unassigned") }]),
              { value: NEW_PARTY, label: t("newCase.party.create") },
              ...parties.map((party) => ({
                value: party.id,
                label: party.tax_id ? t("newCase.party.option", { name: party.legal_name, taxId: party.tax_id }) : party.legal_name,
              })),
            ]}
          />
        )}
      </Field>
      {choice.mode === "new" && (
        <div className="con-grid-2">
          {role.kinds.length > 1 && (
            <div className="con-span">
              <Field label={t("newCase.party.kindField")} required>
                {(control) => (
                  <Select {...control} value={choice.kind} onChange={(event) => onChange({ kind: event.target.value as PartyKind })}>
                    {role.kinds.map((kind) => (
                      <option key={kind} value={kind}>
                        {tEnum("newCase.party.kind", kind)}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            </div>
          )}
          <Field label={t("newCase.party.legalName")} required error={nameError}>
            {(control) => <Input {...control} value={choice.legalName} onChange={(event) => onChange({ legalName: event.target.value })} autoComplete="off" />}
          </Field>
          <Field label={t("newCase.party.taxId")} required={false}>
            {(control) => (
              <Input
                {...control}
                className="mono"
                value={choice.taxId}
                maxLength={13}
                spellCheck={false}
                style={{ textTransform: "uppercase" }}
                onChange={(event) => onChange({ taxId: event.target.value })}
                autoComplete="off"
              />
            )}
          </Field>
          <p className="ink-3 t-small con-span">{t("newCase.party.contact")}</p>
          <Field label={t("newCase.party.contactName")} required={false}>
            {(control) => <Input {...control} value={choice.contactName} onChange={(event) => onChange({ contactName: event.target.value })} autoComplete="off" />}
          </Field>
          <Field label={t("newCase.party.contactEmail")} required={false}>
            {(control) => <Input {...control} type="email" value={choice.contactEmail} onChange={(event) => onChange({ contactEmail: event.target.value })} autoComplete="off" />}
          </Field>
          <Field label={t("newCase.party.contactPhone")} required={false}>
            {(control) => <Input {...control} type="tel" value={choice.contactPhone} onChange={(event) => onChange({ contactPhone: event.target.value })} autoComplete="off" />}
          </Field>
        </div>
      )}
    </fieldset>
  );
}

/** A typed input for an initial attribute; the value is kept as raw text and parsed on submit. */
function CaseFieldInput({
  spec,
  value,
  error,
  onChange,
}: {
  spec: FieldSpec;
  value: string;
  error?: string;
  onChange: (value: string) => void;
}) {
  const required = Boolean(spec.required);
  return (
    <Field label={spec.label} required={required} error={error}>
      {(control) => {
        if (spec.type === "enum") {
          return (
            <Select {...control} value={value} onChange={(event) => onChange(event.target.value)}>
              <option value="" />
              {(spec.options ?? []).map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </Select>
          );
        }
        if (spec.type === "boolean") {
          return (
            <Select {...control} value={value} onChange={(event) => onChange(event.target.value)}>
              <option value="" />
              <option value="true">{t("common.yes")}</option>
              <option value="false">{t("common.no")}</option>
            </Select>
          );
        }
        const numeric = isNumericField(spec);
        return (
          <Input
            {...control}
            type={numeric ? "number" : spec.type === "date" ? "date" : "text"}
            step={spec.type === "integer" ? 1 : numeric ? "any" : undefined}
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
        );
      }}
    </Field>
  );
}
