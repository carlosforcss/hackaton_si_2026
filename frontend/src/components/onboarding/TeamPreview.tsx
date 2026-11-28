import { t, type MessageKey } from "../../i18n";
import { INVITE_ROLES } from "../../mocks/onboarding";
import { DefinitionList } from "../ui";
import type { InviteRow } from "./types";

/** What each role can do, plus the people added so far. */
export function TeamPreview({ rows }: { rows: InviteRow[] }) {
  const invited = rows.filter((row) => row.email.trim() !== "");
  return (
    <>
      <p className="onb-preview-label">{t("onboarding.equipo.previewTitle")}</p>
      <DefinitionList
        columns={1}
        items={INVITE_ROLES.map((role) => ({
          label: t(`onboarding.role.${role}` as MessageKey),
          value: t(`onboarding.roleHint.${role}` as MessageKey),
        }))}
      />
      <section className="onb-group">
        <h3 className="t-h3">{t("onboarding.equipo.previewInvited")}</h3>
        {invited.length === 0 ? (
          <p className="ink-2">{t("onboarding.equipo.previewNone")}</p>
        ) : (
          <ul>
            {invited.map((row) => (
              <li key={row.id} className="row">
                <span>{row.email.trim()}</span>
                <span className="spacer" />
                <span className="ink-2">{t(`onboarding.role.${row.role}` as MessageKey)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
