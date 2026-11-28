import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { t, tError } from "../../i18n";
import { ApiRequestError } from "../../lib/api";
import {
  createDocumentType,
  updateDocumentType,
  type DocumentType,
  type PartyKind,
} from "../../lib/documentTypes";
import { toast } from "../../lib/toast";
import { Button, Check, Field, Input, Sheet, Textarea } from "../ui";

// The submit button lives in the sheet footer, outside the form element, and is bound with the `form` attribute.
const FORM_ID = "document-type-form";
const KINDS: PartyKind[] = ["individual", "legal_entity"];

const schema = z.object({
  name: z.string().trim().min(1, t("documents.error.name")).max(200),
  key: z.string().regex(/^[a-z][a-z0-9_]{1,62}$/, t("documents.error.key")),
  description: z.string().max(1000),
  applies_to: z.array(z.enum(["individual", "legal_entity"])).min(1, t("documents.error.appliesTo")),
  ownership: z.enum(["party", "case"]),
  max_age_days: z.string().refine((value) => value === "" || /^[1-9]\d*$/.test(value), t("documents.error.maxAge")),
  has_expiry: z.boolean(),
});
type FormValues = z.infer<typeof schema>;

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Type being edited; null creates a new one. */
  editing: DocumentType | null;
};

function defaults(editing: DocumentType | null): FormValues {
  return {
    name: editing?.name ?? "",
    key: editing?.key ?? "",
    description: editing?.description ?? "",
    applies_to: editing?.applies_to ?? ["individual", "legal_entity"],
    ownership: editing?.ownership ?? "party",
    max_age_days: editing?.max_age_days ? String(editing.max_age_days) : "",
    has_expiry: editing?.has_expiry ?? false,
  };
}

export function DocumentTypeSheet({ open, onOpenChange, editing }: Props) {
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      width={480}
      title={editing ? t("documents.sheet.editTitle") : t("documents.sheet.createTitle")}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t("resources.cancel")}
          </Button>
          <Button type="submit" form={FORM_ID} variant="primary">
            {editing ? t("resources.save") : t("documents.sheet.create")}
          </Button>
        </>
      }
    >
      <DocumentTypeForm key={editing?.key ?? "new"} editing={editing} onDone={() => onOpenChange(false)} />
    </Sheet>
  );
}

function DocumentTypeForm({ editing, onDone }: { editing: DocumentType | null; onDone: () => void }) {
  const client = useQueryClient();
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: defaults(editing) });
  const { register, handleSubmit, watch, setValue, setError, formState } = form;
  const appliesTo = watch("applies_to");
  const ownership = watch("ownership");

  const save = useMutation({
    mutationFn: (values: FormValues) => {
      const maxAge = values.max_age_days === "" ? null : Number(values.max_age_days);
      if (editing) {
        return updateDocumentType(editing.key, {
          name: values.name,
          description: values.description,
          applies_to: values.applies_to,
          max_age_days: maxAge,
          has_expiry: values.has_expiry,
        });
      }
      return createDocumentType({
        key: values.key,
        name: values.name,
        description: values.description,
        applies_to: values.applies_to,
        ownership: values.ownership,
        max_age_days: maxAge,
        has_expiry: values.has_expiry,
      });
    },
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["document-types"] });
      toast({ title: editing ? t("documents.toast.updated") : t("documents.toast.created") });
      onDone();
    },
    onError: (error) => {
      if (error instanceof ApiRequestError && error.code === "document_type.key_taken") {
        setError("key", { message: tError(error.code) });
        return;
      }
      setServerError(tError(error instanceof ApiRequestError ? error.code : undefined));
    },
  });

  function toggleKind(kind: PartyKind, checked: boolean) {
    const next = checked ? [...appliesTo, kind] : appliesTo.filter((item) => item !== kind);
    setValue("applies_to", KINDS.filter((item) => next.includes(item)), { shouldValidate: true });
  }

  return (
    <form
      id={FORM_ID}
      className="res-form"
      noValidate
      onSubmit={handleSubmit((values) => {
        setServerError(null);
        save.mutate(values);
      })}
    >
      <Field label={t("documents.field.name")} required error={formState.errors.name?.message}>
        {(control) => <Input {...control} {...register("name")} autoComplete="off" />}
      </Field>
      <Field
        label={t("documents.field.key")}
        required
        helper={editing ? t("documents.field.keyHelperEdit") : t("documents.field.keyHelperCreate")}
        error={formState.errors.key?.message}
      >
        {(control) => (
          <Input {...control} {...register("key")} className="mono" readOnly={Boolean(editing)} autoComplete="off" spellCheck={false} />
        )}
      </Field>
      <Field label={t("documents.field.description")} required={false} error={formState.errors.description?.message}>
        {(control) => <Textarea {...control} {...register("description")} />}
      </Field>
      <fieldset className="res-fieldset">
        <legend className="res-legend">{t("documents.field.appliesTo")}</legend>
        {KINDS.map((kind) => (
          <Check key={kind} label={t(`resources.kind.${kind}`)} checked={appliesTo.includes(kind)} onChange={(event) => toggleKind(kind, event.target.checked)} />
        ))}
        {formState.errors.applies_to?.message && (
          <p className="field-error" role="alert">
            {formState.errors.applies_to.message}
          </p>
        )}
      </fieldset>
      <fieldset className="res-fieldset">
        <legend className="res-legend">{t("documents.field.owner")}</legend>
        {(["party", "case"] as const).map((value) => (
          <Check
            key={value}
            type="radio"
            name="ownership"
            label={t(value === "party" ? "documents.field.ownerParty" : "documents.field.ownerCase")}
            checked={ownership === value}
            disabled={Boolean(editing)}
            onChange={() => setValue("ownership", value)}
          />
        ))}
        {editing && <p className="res-hint">{t("documents.field.ownerHelperEdit")}</p>}
      </fieldset>
      <Field
        label={t("documents.field.maxAge")}
        required={false}
        helper={t("documents.field.maxAgeHelper")}
        error={formState.errors.max_age_days?.message}
      >
        {(control) => <Input {...control} {...register("max_age_days")} inputMode="numeric" className="num" />}
      </Field>
      <Check label={t("documents.field.hasExpiry")} {...register("has_expiry")} />
      {serverError && (
        <p className="res-error" role="alert">
          {serverError}
        </p>
      )}
    </form>
  );
}
