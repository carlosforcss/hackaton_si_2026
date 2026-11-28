import { t, type MessageKey } from "../../i18n";
import { useInvitations } from "../../mocks/invitations";
import { updateProgress, useProgress } from "../../mocks/onboarding";
import { useOrgProfile } from "../../mocks/orgProfile";
import { Ficha, type FichaMeta } from "../domain/Ficha";
import { Button, Chip } from "../ui";
import type { StepProps } from "./types";

/** Formal summary of what the wizard configured, laid out as a ficha. */
export function ResumenStep({ userId, go }: StepProps) {
  const progress = useProgress(userId);
  const org = useOrgProfile();
  const invitations = useInvitations().filter((item) => item.kind === "team");

  const dash = t("onboarding.resumen.none");
  const name = org.tradeName.trim() || org.legalName.trim() || dash;
  const meta: FichaMeta[] = [
    { label: t("onboarding.resumen.legalName"), value: org.legalName.trim() || dash },
    { label: t("onboarding.resumen.rfc"), value: org.rfc || dash, mono: true },
    {
      label: t("onboarding.resumen.address"),
      value: org.slug ? `${t("onboarding.organizacion.slugPrefix")}${org.slug}` : dash,
      mono: true,
    },
    {
      label: t("onboarding.resumen.categories"),
      value:
        progress.categories.length === 0 ? (
          dash
        ) : (
          <span className="row-wrap">
            {progress.categories.map((key) => (
              <Chip key={key}>{t(`onboarding.category.${key}` as MessageKey)}</Chip>
            ))}
          </span>
        ),
    },
    {
      label: t("onboarding.resumen.invitations"),
      value:
        invitations.length === 0
          ? t("onboarding.resumen.invitationsNone")
          : t("onboarding.resumen.invitationsCount", { n: invitations.length }),
    },
    {
      label: t("onboarding.resumen.flow"),
      value: progress.flowName
        ? t("onboarding.resumen.flowDraft", { name: progress.flowName })
        : t("onboarding.resumen.flowNone"),
    },
  ];

  function finish() {
    updateProgress(userId, { done: true });
    window.location.assign("/pendientes");
  }

  return (
    <div className="onb-form">
      <Ficha eyebrow={t("onboarding.resumen.eyebrow")} title={name} meta={meta} next={t("onboarding.resumen.next")} />
      <div className="onb-footer">
        <Button variant="ghost" onClick={() => go("flujo")}>
          {t("onboarding.back")}
        </Button>
        <span className="spacer" />
        {progress.flowId && (
          <Button href={`/flujos/${progress.flowId}`}>{t("onboarding.resumen.editFlow")}</Button>
        )}
        <Button variant="primary" onClick={finish}>
          {t("onboarding.resumen.finish")}
        </Button>
      </div>
    </div>
  );
}
