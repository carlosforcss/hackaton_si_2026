import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { t, tEnum, tError } from "../../i18n";
import { ApiRequestError } from "../../lib/api";
import { fetchCaseTypes } from "../../lib/cases";
import { CATEGORIES, type FlowDefinition } from "../../lib/definition";
import { slugKey } from "../../lib/designerReducer";
import { BLANK_TEMPLATE_KEY, blankDefinition, suggestFolioPrefix } from "../../lib/flowTemplates";
import { createCaseType } from "../../lib/flows";
import { errorText } from "../errorMessage";
import { Providers } from "../Providers";
import { AppShell } from "../shell/AppShell";
import { PageHeader } from "../shell/PageHeader";
import { Button, Field, Input, Select } from "../ui";
import { AssistantTeaser, TemplatePicker, useFlowTemplates } from "./TemplatePicker";

const KEY_PATTERN = /^[a-z][a-z0-9_]{1,62}$/;
const PREFIX_PATTERN = /^[A-Z]{2,6}$/;

function NewFlowForm() {
  const queryClient = useQueryClient();
  const templates = useFlowTemplates();
  const caseTypes = useQuery({ queryKey: ["case-types"], queryFn: fetchCaseTypes });
  const [templateKey, setTemplateKey] = useState(BLANK_TEMPLATE_KEY);
  // `null` = follow the template; a string = the user typed it.
  const [name, setName] = useState<string | null>(null);
  const [category, setCategory] = useState<string | null>(null);
  const [key, setKey] = useState<string | null>(null);
  const [prefix, setPrefix] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const template = templates.data?.find((item) => item.key === templateKey);
  const takenKeys = (caseTypes.data ?? []).map((item) => item.key);
  const shownName = name ?? template?.name ?? "";
  const shownCategory = category ?? template?.category ?? "otro";
  const shownKey = key ?? slugKey(shownName || t("designer.new.keyFallback"), takenKeys);
  const shownPrefix = prefix ?? template?.folio_prefix ?? suggestFolioPrefix(shownName);

  const keyTaken = takenKeys.includes(shownKey);
  const errors = {
    name: shownName.trim().length < 3 ? t("designer.new.nameError") : undefined,
    key: !KEY_PATTERN.test(shownKey) ? t("designer.new.keyError") : keyTaken ? tError("case_type.key_taken") : undefined,
    prefix: !PREFIX_PATTERN.test(shownPrefix) ? t("designer.new.prefixError") : undefined,
  };

  const create = useMutation({
    mutationFn: () => {
      const trimmed = shownName.trim();
      const base: FlowDefinition = template ? { ...template.definition, name: trimmed } : blankDefinition(trimmed);
      return createCaseType({ key: shownKey, folio_prefix: shownPrefix, definition: { ...base, category: shownCategory } });
    },
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ["case-types"] });
      // The designer URL carries the id of the draft *version*, not of the case type.
      window.location.replace(`/flujos/${created.version.id}`);
    },
  });

  const serverKeyError = create.error instanceof ApiRequestError && create.error.code === "case_type.key_taken";
  const templateMissing = templateKey !== BLANK_TEMPLATE_KEY && !template;

  return (
    <form
      className="stack-5"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setSubmitted(true);
        if (errors.name || errors.key || errors.prefix || templateMissing) return;
        create.mutate();
      }}
    >
      <Field label={t("designer.new.name")} required error={submitted ? errors.name : undefined} helper={t("designer.new.nameHelp")}>
        {(props) => <Input {...props} value={shownName} maxLength={120} onChange={(event) => setName(event.target.value)} />}
      </Field>
      <Field label={t("designer.new.category")} required>
        {(props) => (
          <Select {...props} value={shownCategory} onChange={(event) => setCategory(event.target.value)}>
            {CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {tEnum("designer.category", item)}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <div className="designer-new-pair">
        <Field
          label={t("designer.new.key")}
          required
          helper={t("designer.new.keyHelp")}
          error={serverKeyError ? errorText(create.error) : submitted ? errors.key : undefined}
        >
          {(props) => <Input {...props} className="mono" value={shownKey} onChange={(event) => setKey(event.target.value)} />}
        </Field>
        <Field label={t("designer.new.prefix")} required helper={t("designer.new.prefixHelp")} error={submitted ? errors.prefix : undefined}>
          {(props) => (
            <Input
              {...props}
              className="mono"
              maxLength={6}
              value={shownPrefix}
              onChange={(event) => setPrefix(event.target.value.toUpperCase().replace(/[^A-Z]/g, ""))}
            />
          )}
        </Field>
      </div>
      <TemplatePicker value={templateKey} onChange={setTemplateKey} />
      <AssistantTeaser />
      {create.isError && !serverKeyError && (
        <p className="field-error" role="alert">
          {errorText(create.error)}
        </p>
      )}
      <div className="row">
        <span className="spacer" />
        <Button href="/flujos" variant="ghost">
          {t("common.cancel")}
        </Button>
        <Button type="submit" variant="primary" loading={create.isPending}>
          {t("designer.new.submit")}
        </Button>
      </div>
    </form>
  );
}


export function NewFlowPage() {
  return (
    <Providers>
      <AppShell width="form">
        <PageHeader title={t("designer.new.title")} description={t("designer.new.description")} />
        <NewFlowForm />
      </AppShell>
    </Providers>
  );
}
