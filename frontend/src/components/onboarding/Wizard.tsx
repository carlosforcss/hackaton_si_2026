import { ChevronDown } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import { t, type MessageKey } from "../../i18n";
import { BRAND_NAME } from "../../lib/brand";
import { pathSegment } from "../../lib/route";
import { useMe } from "../../lib/useMe";
import { getProgress, ONBOARDING_STEPS, useProgress, type OnboardingStep } from "../../mocks/onboarding";
import { useOrgProfile } from "../../mocks/orgProfile";
import { Providers } from "../Providers";
import { Button, Icon, Skeleton, Stepper } from "../ui";
import { CatalogPreview } from "./CatalogPreview";
import { EquipoStep } from "./EquipoStep";
import { FlowPreview } from "./FlowPreview";
import { FlujoStep } from "./FlujoStep";
import { OrganizacionStep } from "./OrganizacionStep";
import { OrgPreview } from "./OrgPreview";
import { ResumenStep } from "./ResumenStep";
import { TeamPreview } from "./TeamPreview";
import { TiposStep } from "./TiposStep";
import type { Drafts, StepProps } from "./types";

const COPY: Record<OnboardingStep, { title: MessageKey; description: MessageKey }> = {
  organizacion: { title: "onboarding.organizacion.title", description: "onboarding.organizacion.description" },
  tipos: { title: "onboarding.tipos.title", description: "onboarding.tipos.description" },
  equipo: { title: "onboarding.equipo.title", description: "onboarding.equipo.description" },
  flujo: { title: "onboarding.flujo.title", description: "onboarding.flujo.description" },
  resumen: { title: "onboarding.resumen.title", description: "onboarding.resumen.description" },
};

const STEP_FORMS: Record<OnboardingStep, ComponentType<StepProps>> = {
  organizacion: OrganizacionStep,
  tipos: TiposStep,
  equipo: EquipoStep,
  flujo: FlujoStep,
  resumen: ResumenStep,
};

function isStep(value: string | undefined): value is OnboardingStep {
  return ONBOARDING_STEPS.includes(value as OnboardingStep);
}

const RAIL_STEPS = ONBOARDING_STEPS.map((key) => ({ key, label: t(`onboarding.step.${key}` as MessageKey) }));

function WizardInner({ step: initialStep }: { step: OnboardingStep }) {
  const me = useMe();
  const user = me.data;
  const [mounted, setMounted] = useState(false);
  const [step, setStep] = useState(initialStep);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [drafts, setDraftState] = useState<Drafts>({ org: {}, rows: null });
  const heading = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);
  const progress = useProgress(user?.id);
  const org = useOrgProfile();

  const setDrafts = useCallback((patch: Partial<Drafts>) => setDraftState((current) => ({ ...current, ...patch })), []);

  const go = useCallback((next: OnboardingStep, replace = false) => {
    window.history[replace ? "replaceState" : "pushState"](null, "", `/bienvenida/${next}`);
    setStep(next);
    setPreviewOpen(false);
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => setMounted(true), []);

  // Browser back/forward between steps (each step is a static page; navigation within the wizard is client-side).
  useEffect(() => {
    const onPop = () => {
      const segment = pathSegment(1);
      if (isStep(segment)) setStep(segment);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Signed out: the 401 handler never fires because /me answers null, so redirect here.
  useEffect(() => {
    if (mounted && !me.isPlaceholderData && me.isFetched && me.data === null) {
      const next = window.location.pathname + window.location.search;
      window.location.assign(`/entrar?next=${encodeURIComponent(next)}`);
    }
  }, [mounted, me.isPlaceholderData, me.isFetched, me.data]);

  // A URL ahead of the step the user reached goes back to the reached one.
  useEffect(() => {
    if (!user) return;
    const reached = getProgress(user.id).reached;
    if (ONBOARDING_STEPS.indexOf(step) > reached) go(ONBOARDING_STEPS[reached], true);
  }, [user, step, go]);

  useEffect(() => {
    document.title = `${t(COPY[step].title)} · ${BRAND_NAME}`;
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    heading.current?.focus();
  }, [step]);

  const ready = mounted && user;
  const Form = STEP_FORMS[step];
  const hasPreview = step !== "resumen";
  const orgForPreview = { ...org, ...drafts.org };

  return (
    <div className="onb" data-preview={hasPreview}>
      <aside className="onb-rail">
        <a className="onb-brand" href="/">
          {BRAND_NAME}
        </a>
        <nav aria-label={t("onboarding.stepsLabel")}>
          <Stepper
            label={t("onboarding.stepsLabel")}
            steps={RAIL_STEPS}
            current={step}
            reached={progress.reached}
            onSelect={(key) => go(key as OnboardingStep)}
          />
        </nav>
        <div className="onb-rail-note stack-3">
          <p className="t-small ink-2">{t("onboarding.saved")}</p>
          <Button variant="ghost" size="compact" href="/pendientes">
            {t("onboarding.exit")}
          </Button>
        </div>
      </aside>

      <main className="onb-main" id="contenido">
        <div className="onb-main-inner" data-wide={!hasPreview}>
          <header className="onb-head">
            <h1 ref={heading} tabIndex={-1} className="t-h1">
              {t(COPY[step].title)}
            </h1>
            <p className="t-body-lg ink-2">{t(COPY[step].description)}</p>
          </header>
          {ready ? (
            <Form
              key={step}
              userId={user.id}
              userEmail={user.email}
              entityName={user.entity_name}
              go={go}
              setDrafts={setDrafts}
            />
          ) : (
            <div role="status" aria-label={t("onboarding.loading")}>
              <Skeleton rows={4} height={36} />
            </div>
          )}
        </div>
      </main>

      {hasPreview && (
        <aside className="onb-preview" data-open={previewOpen} aria-label={t("onboarding.preview")}>
          <button
            type="button"
            className="onb-preview-toggle"
            aria-expanded={previewOpen}
            aria-controls="onb-preview-body"
            onClick={() => setPreviewOpen((open) => !open)}
          >
            {t("onboarding.preview")}
            <Icon icon={ChevronDown} />
          </button>
          <div className="onb-preview-body" id="onb-preview-body">
            {ready && step === "organizacion" && <OrgPreview org={orgForPreview} />}
            {ready && step === "tipos" && <CatalogPreview userId={user.id} />}
            {ready && step === "equipo" && <TeamPreview rows={drafts.rows ?? []} />}
            {ready && step === "flujo" && <FlowPreview userId={user.id} />}
          </div>
        </aside>
      )}
    </div>
  );
}

export default function Wizard({ step }: { step: OnboardingStep }) {
  return (
    <Providers>
      <WizardInner step={step} />
    </Providers>
  );
}
