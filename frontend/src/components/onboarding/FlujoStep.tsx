import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { t } from "../../i18n";
import { fetchCaseTypes, type CaseType } from "../../lib/cases";
import { createCaseType, type VersionSummary } from "../../lib/flows";
import { reachStep, updateProgress, useProgress } from "../../mocks/onboarding";
import { errorText } from "../errorMessage";
import { AssistantTeaser, TemplatePicker, useFlowTemplates } from "../designer/TemplatePicker";
import { flowSpecFor } from "./flowSpec";
import { StepFooter } from "./StepFooter";
import type { StepProps } from "./types";

type CaseTypeWithVersions = CaseType & { versions?: VersionSummary[] };

/** Id of the version the designer opens (`/flujos/<id>`): the draft when there is one, else the published one. */
function designerVersionId(caseType: CaseTypeWithVersions): string | null {
  const draft = caseType.versions?.find((version) => version.status === "draft");
  return draft?.id ?? caseType.current_version?.id ?? caseType.versions?.[0]?.id ?? null;
}

export function FlujoStep({ userId, go }: StepProps) {
  const progress = useProgress(userId);
  const queryClient = useQueryClient();
  const templates = useFlowTemplates();
  const [missing, setMissing] = useState(false);

  const create = useMutation({
    mutationFn: async () => {
      const spec = flowSpecFor(progress.template, templates.data);
      if (!spec) throw new Error("template");
      // Reuse a flow with the same key instead of failing with case_type.key_taken (returning to this step).
      const existing = (await fetchCaseTypes()).find((item) => item.key === spec.key) as CaseTypeWithVersions | undefined;
      if (existing) {
        return { caseTypeId: existing.id, flowId: designerVersionId(existing), flowName: existing.name };
      }
      const created = await createCaseType({
        key: spec.key,
        folio_prefix: spec.folioPrefix,
        definition: spec.definition,
      });
      // `created.id` is the case type id; the designer URL uses the draft version's id.
      return { caseTypeId: created.id, flowId: created.version.id, flowName: spec.name };
    },
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ["case-types"] });
      updateProgress(userId, result);
      reachStep(userId, 4);
      go("resumen");
    },
  });

  return (
    <form
      className="onb-form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!progress.template || !flowSpecFor(progress.template, templates.data)) return setMissing(true);
        setMissing(false);
        create.mutate();
      }}
    >
      <TemplatePicker
        value={progress.template ?? undefined}
        onChange={(key) => {
          setMissing(false);
          create.reset();
          updateProgress(userId, { template: key });
        }}
      />
      <AssistantTeaser />
      {missing && (
        <p className="field-error" role="alert">
          {t("onboarding.flujo.required")}
        </p>
      )}
      {create.isError && (
        <p className="field-error" role="alert">
          {errorText(create.error)}
        </p>
      )}
      <StepFooter
        onBack={() => go("equipo")}
        loading={create.isPending}
        submitLabel={t("onboarding.flujo.create")}
      />
    </form>
  );
}
