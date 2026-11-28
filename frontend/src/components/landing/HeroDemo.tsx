import { useEffect, useState } from "react";
import { useReducedMotion } from "motion/react";
import { t } from "../../i18n";
import { formatDateUi } from "../../lib/format";
import { createTimeline } from "../../lib/timeline";
import {
  HERO_BASE_DOCUMENTS,
  HERO_CASE,
  HERO_CONFLICT,
  HERO_CONFLICT_FIELD,
  HERO_CSF,
  HERO_CSF_PENDING,
  HERO_LOSER,
  HERO_READING,
  HERO_REVIEWER,
  HERO_STEP_AFTER,
  HERO_STEP_BEFORE,
  HERO_TODAY,
  HERO_WINNER,
} from "../../mocks/heroDemo";
import { DocumentRow } from "../domain/DocumentRow";
import { Ficha } from "../domain/Ficha";
import { Careo, discardedNote } from "../moments/Careo";
import { Foliado } from "../moments/Foliado";
import { Lectura } from "../moments/Lectura";
import { DiasHabiles } from "../moments/DiasHabiles";
import { Button } from "../ui";

/** The sequence, in order. `resolved` is also the end state shown at once under reduced motion. */
type Phase = "start" | "folio" | "arrived" | "lectura" | "careo" | "resolved";
const ORDER: Phase[] = ["start", "folio", "arrived", "lectura", "careo", "resolved"];
const reached = (phase: Phase, at: Phase) => ORDER.indexOf(phase) >= ORDER.indexOf(at);

const FOLIO_MS = 1100;
const ARRIVAL_MS = 700;
const LECTURA_MS = 2800;
const CAREO_MS = 1600;

const FIRMA_DUE = HERO_STEP_AFTER.due_at ?? "";

/** Product view of the landing: one scripted sequence of foliado, lectura and careo on the La Norteña credit. */
export function HeroDemo() {
  const reduced = Boolean(useReducedMotion());
  const [run, setRun] = useState(0);
  const [phase, setPhase] = useState<Phase>("start");
  const [resolvedAt, setResolvedAt] = useState<Date | null>(null);

  useEffect(() => {
    if (reduced) {
      setResolvedAt(new Date());
      setPhase("resolved");
      return;
    }
    const timeline = createTimeline();
    setResolvedAt(null);
    setPhase("folio");
    void (async () => {
      await timeline.step(FOLIO_MS);
      setPhase("arrived");
      await timeline.step(ARRIVAL_MS);
      setPhase("lectura");
      await timeline.step(LECTURA_MS);
      setPhase("careo");
      await timeline.step(CAREO_MS);
      setResolvedAt(new Date());
      setPhase("resolved");
    })();
    return () => timeline.cancel();
  }, [run, reduced]);

  const csfArrived = reached(phase, "arrived");
  const resolved = reached(phase, "resolved");
  const csf = resolved ? { ...HERO_CSF, status: "valid" as const } : csfArrived ? { ...HERO_CSF, status: "in_review" as const } : HERO_CSF_PENDING;
  const step = resolved ? HERO_STEP_AFTER : HERO_STEP_BEFORE;
  const who = step.assignee.name ?? "";

  const live: Partial<Record<Phase, string>> = {
    folio: t("landing.hero.live.folio", { folio: HERO_CASE.folio }),
    arrived: t("landing.hero.live.arrived", { doc: HERO_CSF.label }),
    careo: t("landing.hero.live.conflict", { field: HERO_CONFLICT_FIELD.label }),
    resolved: t("landing.hero.live.resolved", { name: HERO_REVIEWER, source: HERO_WINNER.document_label ?? "", step: HERO_STEP_AFTER.name }),
  };

  return (
    <div className="hero-demo" id="expediente-ejemplo" role="region" aria-label={t("landing.hero.demoLabel")} tabIndex={-1}>
      <Ficha
        flowName={HERO_CASE.case_type.name}
        flowVersion={HERO_CASE.case_type.version}
        title={HERO_CASE.title}
        status="open"
        meta={[
          { label: t("landing.hero.meta.folio"), value: <Foliado folio={HERO_CASE.folio} play={run} />, mono: true },
          { label: t("landing.hero.meta.party"), value: HERO_CASE.parties[0].legal_name },
          { label: t("landing.hero.meta.manager"), value: HERO_CASE.manager?.full_name ?? t("common.dash") },
          { label: t("landing.hero.meta.opened"), value: formatDateUi(HERO_CASE.opened_at) },
        ]}
        next={
          <span className="hero-demo__next" key={step.key}>
            {t("landing.hero.next", { step: step.name, who })} {resolved && <DiasHabiles due={FIRMA_DUE} from={HERO_TODAY} />}
          </span>
        }
      />

      <section className="hero-demo__documents" aria-labelledby="hero-demo-docs">
        <h2 className="t-h3" id="hero-demo-docs">
          {t("landing.hero.documents")}
        </h2>
        <div className="hero-demo__list">
          {HERO_BASE_DOCUMENTS.map((doc) => (
            <DocumentRow key={doc.key} doc={doc} now={HERO_TODAY} />
          ))}
          <DocumentRow doc={csf} now={HERO_TODAY} className={csfArrived ? "hero-demo__arrived" : undefined} />
        </div>
      </section>

      <div className="hero-demo__stage">
        {phase === "lectura" && (
          <div className="hero-demo__lectura">
            <Lectura fields={HERO_READING} play={run} title={HERO_CSF.label} />
          </div>
        )}
        {reached(phase, "careo") && (
          <section className="conflict-panel hero-demo__conflict" aria-label={t("conflict.title")}>
            <header className="conflict-head">
              <h3 className="t-h3">{t("conflict.title")}</h3>
              <p className="t-small ink-2">{t("conflict.description", { field: HERO_CONFLICT_FIELD.label })}</p>
            </header>
            <Careo
              candidates={HERO_CONFLICT}
              chosenId={resolved ? HERO_WINNER.id : undefined}
              resolvedNote={
                resolved && resolvedAt ? discardedNote(HERO_LOSER.document_label ?? "", HERO_REVIEWER, resolvedAt) : undefined
              }
            />
            {!resolved && <p className="t-small ink-3">{t("landing.hero.reviewing", { name: HERO_REVIEWER })}</p>}
          </section>
        )}
      </div>

      <span className="visually-hidden" aria-live="polite">
        {live[phase] ?? ""}
      </span>

      <div className="hero-demo__foot">
        <p className="t-micro ink-3">{t("landing.hero.note")}</p>
        <Button variant="ghost" size="compact" onClick={() => setRun((n) => n + 1)}>
          {t("landing.hero.replay")}
        </Button>
      </div>
    </div>
  );
}
