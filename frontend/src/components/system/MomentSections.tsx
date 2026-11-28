import { useEffect, useState } from "react";
import { t, tEnum } from "../../i18n";
import { displayValue, formatDateUi } from "../../lib/format";
import { createTimeline } from "../../lib/timeline";
import { seedCase, seedDocuments, seedFields, seedPeople, SEED_NEW_FOLIO } from "../../mocks/seed";
import { DIAS_FROM, DIAS_SAMPLES } from "../../mocks/systemSample";
import { Field, Input } from "../ui";
import { Careo, discardedNote, type CareoCandidate } from "../moments/Careo";
import { DiasHabiles } from "../moments/DiasHabiles";
import { Foliado } from "../moments/Foliado";
import { Lectura, type LecturaField } from "../moments/Lectura";
import { Presencia } from "../moments/Presencia";
import { Verificacion } from "../moments/Verificacion";
import { Block, PlayButton, Section } from "./Specimen";
import type { Anchor } from "./DomainSections";

const csf = seedDocuments.find((doc) => doc.key === "csf_acreditado") ?? seedDocuments[0];

const LECTURA_FIELDS: LecturaField[] = ["rfc", "razon_social", "regimen_fiscal"].flatMap((key) => {
  const field = seedFields.find((item) => item.key === key);
  const candidate = field?.candidates.find((item) => item.document === csf.key);
  return field && candidate ? [{ key, label: field.label, value: displayValue(candidate.value), confidence: candidate.confidence ?? 0 }] : [];
});

const conflictField = seedFields.find((field) => field.conflict) ?? seedFields[0];
const CAREO_CANDIDATES: CareoCandidate[] = conflictField.candidates.map((candidate) => ({
  id: candidate.id,
  value: displayValue(candidate.value),
  source: candidate.document_label ?? t("ref.manual"),
  confidence: candidate.confidence ?? undefined,
}));

/** Header of one moment: title, what it shows, and its "Reproducir" button. */
function Moment({ id, onPlay, children }: { id: string; onPlay: () => void; children: React.ReactNode }) {
  return (
    <Block title={tEnum("system.moment", id)} note={tEnum("system.momentText", id)} action={<PlayButton onPlay={onPlay} />}>
      <div className="sys-card sys-pad sys-moment">{children}</div>
    </Block>
  );
}

function FoliadoMoment() {
  const [play, setPlay] = useState(0);
  return (
    <Moment id="foliado" onPlay={() => setPlay((n) => n + 1)}>
      <p className="sys-foliado">
        <Foliado folio={SEED_NEW_FOLIO} play={play} />
      </p>
    </Moment>
  );
}

function LecturaMoment() {
  const [play, setPlay] = useState(0);
  return (
    <Moment id="lectura" onPlay={() => setPlay((n) => n + 1)}>
      <Lectura fields={LECTURA_FIELDS} play={play} regions={csf.capture_meta?.regions} title={csf.label} />
    </Moment>
  );
}

function CareoMoment() {
  const [play, setPlay] = useState(0);
  const [chosen, setChosen] = useState<string | undefined>();

  // Reproducir: back to the open comparison, then the simulated reviewer picks the acta value after 1.2 s.
  useEffect(() => {
    if (play === 0) return;
    const timeline = createTimeline();
    setChosen(undefined);
    void timeline.step(1200).then(() => setChosen(CAREO_CANDIDATES[0].id));
    return () => timeline.cancel();
  }, [play]);

  const discarded = CAREO_CANDIDATES.find((candidate) => candidate.id !== chosen);
  const note = chosen && discarded ? discardedNote(discarded.source, seedPeople.luis.full_name, "2026-11-28T14:32:00Z") : undefined;
  return (
    <Moment id="careo" onPlay={() => setPlay((n) => n + 1)}>
      <Careo candidates={CAREO_CANDIDATES} chosenId={chosen} onChoose={setChosen} resolvedNote={note} />
    </Moment>
  );
}

function VerificacionMoment({ anchor, origin }: { anchor: Anchor | null; origin: string }) {
  const [play, setPlay] = useState(0);
  const hash = anchor?.hash ?? "";
  // A different last character stands for a document nobody ever issued.
  const stranger = hash ? hash.slice(0, -1) + (hash.endsWith("0") ? "1" : "0") : "";
  return (
    <Moment id="verificacion" onPlay={() => setPlay((n) => n + 1)}>
      {anchor ? (
        <div className="sys-verify">
          <Verificacion
            status="authentic"
            folio={seedCase.folio}
            date={anchor.at}
            hash={hash}
            play={play}
            url={origin ? `${origin}/verificar/${seedCase.folio}/${hash}` : undefined}
          />
          <Verificacion status="tampered" folio={seedCase.folio} brokenAt={7} hash={hash} play={play} />
          <Verificacion status="unknown" folio={seedCase.folio} hash={stranger} play={play} />
        </div>
      ) : (
        <p className="t-small ink-2" role="status">
          {t("common.loading")}
        </p>
      )}
    </Moment>
  );
}

function DiasMoment() {
  const [play, setPlay] = useState(0);
  const [custom, setCustom] = useState("2026-11-20");
  return (
    <Moment id="dias" onPlay={() => setPlay((n) => n + 1)}>
      <div className="sys-dias" key={play}>
        <p className="t-small ink-2">{t("system.dias.from", { date: formatDateUi(DIAS_FROM) })}</p>
        <ul className="stack-3">
          {DIAS_SAMPLES.map((due) => (
            <li key={due} className="sys-dias-row">
              <span className="t-small ink-2 num">{formatDateUi(due)}</span>
              <DiasHabiles due={due} from={DIAS_FROM} />
            </li>
          ))}
          <li className="sys-dias-row">
            <Field label={t("system.dias.custom")}>
              {(c) => <Input {...c} type="date" value={custom} onChange={(event) => setCustom(event.target.value)} />}
            </Field>
            {custom && <DiasHabiles due={custom} from={DIAS_FROM} />}
          </li>
        </ul>
      </div>
    </Moment>
  );
}

function PresenciaMoment() {
  const [play, setPlay] = useState(0);
  return (
    <Moment id="presencia" onPlay={() => setPlay((n) => n + 1)}>
      <div className="stack-3">
        <Presencia key={play} caseId={seedCase.id} simulate />
        <p className="t-small ink-2">{t("system.presencia.simulated")}</p>
      </div>
    </Moment>
  );
}

export function MomentsSection({ anchor, origin }: { anchor: Anchor | null; origin: string }) {
  return (
    <Section id="moments">
      <FoliadoMoment />
      <LecturaMoment />
      <CareoMoment />
      <VerificacionMoment anchor={anchor} origin={origin} />
      <DiasMoment />
      <PresenciaMoment />
    </Section>
  );
}
