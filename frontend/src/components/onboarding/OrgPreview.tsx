import { t } from "../../i18n";
import { formatDateTimeUi } from "../../lib/format";
import { ORG_PREVIEW_SAMPLE, ORG_TEXT_ON_COLOR, orgColorHex, type OrgProfile } from "../../mocks/orgProfile";
import { MockNotice } from "../ui";

/** Portal header and acuse de recibo header with the organization's name, logo and color. */
export function OrgPreview({ org }: { org: OrgProfile }) {
  const name = org.tradeName.trim() || org.legalName.trim() || t("onboarding.preview.org.namePlaceholder");
  const color = orgColorHex(org.color);
  return (
    <>
      <section className="stack-2" aria-label={t("onboarding.preview.org.portal")}>
        <p className="onb-preview-label">{t("onboarding.preview.org.portal")}</p>
        <div>
          <div className="org-portal-head" style={{ background: color, color: ORG_TEXT_ON_COLOR }}>
            {org.logo && <img src={org.logo} alt="" />}
            <span className="t-h3">{name}</span>
          </div>
          <div className="org-portal-body">
            <p className="t-h3">{t("onboarding.preview.org.portalGreeting")}</p>
            <p className="ink-2">{t("onboarding.preview.org.portalMissing")}</p>
          </div>
        </div>
      </section>
      <section className="stack-2" aria-label={t("onboarding.preview.org.acuse")}>
        <p className="onb-preview-label">{t("onboarding.preview.org.acuse")}</p>
        <div className="org-acuse">
          <div className="org-acuse-head" style={{ borderBottomColor: color }}>
            <span className="org-acuse-brand">
              {org.logo && <img src={org.logo} alt="" />}
              {name}
            </span>
            <span className="org-acuse-meta">
              <span className="t-small ink-2">{t("onboarding.preview.org.acuseTitle")}</span>
              <br />
              <span className="mono t-small">{ORG_PREVIEW_SAMPLE.folio}</span>
            </span>
          </div>
          <p className="t-small ink-2">{formatDateTimeUi(ORG_PREVIEW_SAMPLE.issuedAt)}</p>
        </div>
      </section>
      <MockNotice />
    </>
  );
}
