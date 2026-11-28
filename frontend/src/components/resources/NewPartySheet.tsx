import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { t, tError } from "../../i18n";
import { ApiRequestError } from "../../lib/api";
import { createParty } from "../../lib/cases";
import { toast } from "../../lib/toast";
import { Button, Field, Input, Select, Sheet } from "../ui";

const schema = z.object({
  kind: z.enum(["individual", "legal_entity"]),
  legal_name: z.string().trim().min(1, t("parties.error.legalName")).max(200),
  tax_id: z.string().trim().refine((value) => value === "" || /^\S{12,13}$/.test(value), t("parties.error.taxId")),
});
type FormValues = z.infer<typeof schema>;

export type PartyDraft = { kind: FormValues["kind"]; legal_name: string; tax_id: string };

const EMPTY: PartyDraft = { kind: "legal_entity", legal_name: "", tax_id: "" };
const FORM_ID = "new-party-form";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Prefill (e.g. the sample party of the empty state). */
  initial?: PartyDraft;
};

export function NewPartySheet({ open, onOpenChange, initial }: Props) {
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      width={480}
      title={t("parties.sheet.title")}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t("resources.cancel")}
          </Button>
          <Button type="submit" form={FORM_ID} variant="primary">
            {t("parties.sheet.create")}
          </Button>
        </>
      }
    >
      <NewPartyForm initial={initial ?? EMPTY} onDone={() => onOpenChange(false)} />
    </Sheet>
  );
}

function NewPartyForm({ initial, onDone }: { initial: PartyDraft; onDone: () => void }) {
  const client = useQueryClient();
  const [serverError, setServerError] = useState<string | null>(null);
  const { register, handleSubmit, setError, formState } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: initial,
  });

  const create = useMutation({
    mutationFn: (values: FormValues) =>
      createParty({ kind: values.kind, legal_name: values.legal_name, tax_id: values.tax_id === "" ? undefined : values.tax_id.toUpperCase() }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["parties"] });
      toast({ title: t("parties.toast.created") });
      onDone();
    },
    onError: (error) => {
      const code = error instanceof ApiRequestError ? error.code : undefined;
      if (code === "party.tax_id_taken") setError("tax_id", { message: tError(code) });
      else setServerError(tError(code));
    },
  });

  return (
    <form
      id={FORM_ID}
      className="res-form"
      noValidate
      onSubmit={handleSubmit((values) => {
        setServerError(null);
        create.mutate(values);
      })}
    >
      <Field label={t("parties.field.kind")} required>
        {(control) => (
          <Select {...control} {...register("kind")}>
            <option value="legal_entity">{t("resources.kind.legal_entity")}</option>
            <option value="individual">{t("resources.kind.individual")}</option>
          </Select>
        )}
      </Field>
      <Field label={t("parties.field.legalName")} required error={formState.errors.legal_name?.message}>
        {(control) => <Input {...control} {...register("legal_name")} autoComplete="off" />}
      </Field>
      <Field label={t("parties.field.taxId")} required={false} helper={t("parties.field.taxIdHelper")} error={formState.errors.tax_id?.message}>
        {(control) => <Input {...control} {...register("tax_id")} className="mono" autoComplete="off" spellCheck={false} style={{ textTransform: "uppercase" }} />}
      </Field>
      {serverError && (
        <p className="res-error" role="alert">
          {serverError}
        </p>
      )}
    </form>
  );
}
