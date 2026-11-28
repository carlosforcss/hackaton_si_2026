import { useEffect, useMemo, useState, type FormEvent } from "react";
import { t, tEnum } from "../i18n";
import { fetchMe } from "../lib/auth";
import {
  createContact,
  createParty,
  fetchCaseTypes,
  fetchParties,
  openCase,
  type CaseType,
  type FieldSpec,
  type Party,
  type PartyRole,
} from "../lib/cases";
import { Alert, FieldInput, parseFieldValue } from "./common";
import { errorText } from "./errorMessage";

type Choice = {
  mode: "none" | "existing" | "new";
  partyId: string;
  legalName: string;
  taxId: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
};

const EMPTY: Choice = {
  mode: "none",
  partyId: "",
  legalName: "",
  taxId: "",
  contactName: "",
  contactEmail: "",
  contactPhone: "",
};

/** Fields the opener must capture: nothing else will ever provide them. */
function initialFields(definition: CaseType["current_version"]): FieldSpec[] {
  if (!definition) return [];
  const { fields = [], steps } = definition.definition;
  const handled = new Set<string>();
  for (const step of steps) {
    for (const key of step.config?.captures ?? []) handled.add(key);
    if (step.config?.reference_field) handled.add(step.config.reference_field);
  }
  return fields.filter((field) => !field.sources?.length && !handled.has(field.key));
}

export default function NewCaseForm() {
  const [types, setTypes] = useState<CaseType[] | null>(null);
  const [parties, setParties] = useState<Party[]>([]);
  const [typeId, setTypeId] = useState("");
  const [title, setTitle] = useState("");
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const [values, setValues] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchMe()
      .then((user) => {
        if (user === null) window.location.assign("/login");
      })
      .catch((err) => setError(errorText(err)));
    fetchCaseTypes()
      .then((list) => setTypes(list.filter((type) => type.current_version)))
      .catch((err) => setError(errorText(err)));
    fetchParties().then(setParties).catch((err) => setError(errorText(err)));
  }, []);

  const type = types?.find((item) => item.id === typeId);
  const definition = type?.current_version?.definition;
  const fields = useMemo(() => initialFields(type?.current_version ?? null), [type]);

  function selectType(id: string) {
    setTypeId(id);
    setValues({});
    const next: Record<string, Choice> = {};
    const found = types?.find((item) => item.id === id)?.current_version?.definition;
    for (const role of found?.party_roles ?? []) {
      next[role.role] = { ...EMPTY, mode: (role.min ?? 1) >= 1 ? "new" : "none" };
    }
    setChoices(next);
  }

  function patch(role: string, change: Partial<Choice>) {
    setChoices((current) => ({ ...current, [role]: { ...current[role], ...change } }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!type || !definition) return;
    setPending(true);
    setError(null);
    try {
      const assigned: { party_id: string; role: string; is_primary: boolean }[] = [];
      for (const role of definition.party_roles) {
        const choice = choices[role.role];
        if (!choice || choice.mode === "none") continue;
        let partyId = choice.partyId;
        if (choice.mode === "new") {
          const party = await createParty({
            kind: role.kinds[0],
            legal_name: choice.legalName,
            tax_id: choice.taxId.trim() || undefined,
          });
          partyId = party.id;
          if (choice.contactName.trim()) {
            await createContact(party.id, {
              full_name: choice.contactName,
              email: choice.contactEmail.trim() || undefined,
              phone: choice.contactPhone.trim() || undefined,
            });
          }
        }
        assigned.push({ party_id: partyId, role: role.role, is_primary: Boolean(role.primary) });
      }
      const attributes: Record<string, unknown> = {};
      for (const field of fields) {
        const parsed = parseFieldValue(field, values[field.key] ?? "");
        if (parsed !== undefined) attributes[field.key] = parsed;
      }
      const created = await openCase({ case_type_id: type.id, title, parties: assigned, attributes });
      window.location.assign(`/expediente?id=${created.id}`);
    } catch (err) {
      setError(errorText(err));
      setPending(false);
    }
  }

  if (types === null && !error) return <p>{t("common.loading")}</p>;

  return (
    <section>
      <h1>{t("newCase.title")}</h1>
      {types && types.length === 0 && <p className="muted">{t("newCase.noTypes")}</p>}
      <form onSubmit={handleSubmit}>
        <label>
          {t("newCase.type")}
          <select value={typeId} onChange={(e) => selectType(e.target.value)} required>
            <option value="">{t("newCase.typePlaceholder")}</option>
            {(types ?? []).map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>
        </label>

        {definition && (
          <>
            <label>
              {t("newCase.name")}
              <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} required />
            </label>

            <h2>{t("newCase.parties")}</h2>
            {definition.party_roles.map((role) => (
              <PartyChoice
                key={role.role}
                role={role}
                parties={parties.filter((party) => role.kinds.includes(party.kind))}
                choice={choices[role.role] ?? EMPTY}
                onChange={(change) => patch(role.role, change)}
              />
            ))}

            {fields.length > 0 && <h2>{t("newCase.attributes")}</h2>}
            {fields.map((field) => (
              <FieldInput
                key={field.key}
                spec={field}
                value={values[field.key] ?? ""}
                onChange={(value) => setValues({ ...values, [field.key]: value })}
              />
            ))}
          </>
        )}

        {error && <Alert>{error}</Alert>}
        <button type="submit" disabled={pending || !definition}>
          {pending ? t("newCase.submitting") : t("newCase.submit")}
        </button>
      </form>
    </section>
  );
}

function PartyChoice({
  role,
  parties,
  choice,
  onChange,
}: {
  role: PartyRole;
  parties: Party[];
  choice: Choice;
  onChange: (change: Partial<Choice>) => void;
}) {
  const required = (role.min ?? 1) >= 1;
  return (
    <fieldset>
      <legend>
        {role.label}
        {required && <span className="muted"> · {t("newCase.party.required")}</span>}
        <span className="muted"> · {role.kinds.map((kind) => tEnum("newCase.party.kind", kind)).join(" / ")}</span>
      </legend>
      <label>
        {t("newCase.party.existing")}
        <select
          value={choice.mode === "existing" ? choice.partyId : choice.mode === "new" ? "__new" : ""}
          onChange={(e) => {
            const value = e.target.value;
            if (value === "") onChange({ mode: "none", partyId: "" });
            else if (value === "__new") onChange({ mode: "new", partyId: "" });
            else onChange({ mode: "existing", partyId: value });
          }}
        >
          {!required && <option value="">{t("newCase.party.unassigned")}</option>}
          <option value="__new">{t("newCase.party.create")}</option>
          {parties.map((party) => (
            <option key={party.id} value={party.id}>
              {party.legal_name}{party.tax_id ? ` · ${party.tax_id}` : ""}
            </option>
          ))}
        </select>
      </label>
      {choice.mode === "new" && (
        <div className="grid-2">
          <label>
            {t("newCase.party.legalName")}
            <input type="text" value={choice.legalName} onChange={(e) => onChange({ legalName: e.target.value })} required />
          </label>
          <label>
            {t("newCase.party.taxId")}
            <input type="text" value={choice.taxId} onChange={(e) => onChange({ taxId: e.target.value })} maxLength={13} />
          </label>
          <p className="muted wide-field">{t("newCase.party.contact")}</p>
          <label>
            {t("newCase.party.contactName")}
            <input type="text" value={choice.contactName} onChange={(e) => onChange({ contactName: e.target.value })} />
          </label>
          <label>
            {t("newCase.party.contactEmail")}
            <input type="text" value={choice.contactEmail} onChange={(e) => onChange({ contactEmail: e.target.value })} />
          </label>
          <label>
            {t("newCase.party.contactPhone")}
            <input type="text" value={choice.contactPhone} onChange={(e) => onChange({ contactPhone: e.target.value })} />
          </label>
        </div>
      )}
    </fieldset>
  );
}
