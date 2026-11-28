import { useMemo, useState } from "react";
import { t, tEnum } from "../../i18n";
import type { CaseDocument, StepKind } from "../../lib/cases";
import { formatDateUi } from "../../lib/format";
import { toast } from "../../lib/toast";
import { seedCase, seedDocuments, seedFields, seedParty, seedPeople, seedSteps } from "../../mocks/seed";
import { SYSTEM_ORG_NAME } from "../../mocks/systemSample";
import { Button, Identifier, Kbd, StatusBadge } from "../ui";
import { ConflictPanel } from "../domain/ConflictPanel";
import { Constancia, printConstancia, type ConstanciaKind } from "../domain/Constancia";
import { DocumentPreview } from "../domain/DocumentPreview";
import { DocumentRow } from "../domain/DocumentRow";
import { DocumentThumb } from "../domain/DocumentThumb";
import { Ficha } from "../domain/Ficha";
import { QrCode } from "../domain/QrCode";
import { SourceRef } from "../domain/SourceRef";
import { assigneeLabel, caseStepCardProps, StepCard } from "../domain/StepCard";
import { discardedNote } from "../moments/Careo";
import { DiasHabiles } from "../moments/DiasHabiles";
import { Presencia } from "../moments/Presencia";
import { SegmentedControl } from "../ui";
import { Block, Section, Specimen } from "./Specimen";

export type Anchor = { hash: string; at: string };

const docByKey = (key: string): CaseDocument => seedDocuments.find((doc) => doc.key === key) ?? seedDocuments[0];
const DOC_LABELS = Object.fromEntries(seedDocuments.map((doc) => [doc.key, doc.label]));
const PARTY_ROLE_LABELS = Object.fromEntries(seedCase.parties.map((party) => [party.role, party.role_label]));
const STEP_KINDS: StepKind[] = ["form", "document_upload", "photo_capture", "e_signature", "approval", "external_action", "checklist"];

// ── Ficha ─────────────────────────────────────────────────────────────────

export function FichaSection() {
  const done = seedCase.steps.filter((step) => step.status === "completed").length;
  const nextStep = seedCase.steps.find((step) => step.key === "dictamen_credito") ?? seedCase.steps[0];
  const meta = [
    { label: t("system.ficha.folio"), value: <Identifier value={seedCase.folio} /> },
    { label: t("system.ficha.holder"), value: seedParty.legal_name },
    { label: t("system.ficha.rfc"), value: seedParty.tax_id ?? t("common.dash"), mono: true },
    { label: t("system.ficha.manager"), value: seedCase.manager?.full_name },
    { label: t("system.ficha.opened"), value: formatDateUi(seedCase.opened_at) },
    { label: t("system.ficha.due"), value: formatDateUi(seedCase.due_at) },
    { label: t("system.ficha.progress"), value: t("system.ficha.progressValue", { done, total: seedCase.steps.length }) },
  ];
  const next = (
    <>
      {t("system.ficha.nextLead", { step: nextStep.name, who: assigneeLabel(nextStep.assignee, PARTY_ROLE_LABELS) })}{" "}
      {nextStep.due_at && <DiasHabiles due={nextStep.due_at} />}
    </>
  );
  return (
    <Section id="ficha">
      <Block title={t("system.ficha.full")} note={t("system.ficha.fullNote")}>
        <Ficha
          flowName={seedCase.case_type.name}
          flowVersion={seedCase.case_type.version}
          title={seedCase.title}
          status={seedCase.status}
          meta={meta}
          next={next}
          presence={<Presencia caseId={seedCase.id} simulate />}
        />
      </Block>
      <Block title={t("system.ficha.record")} note={t("system.ficha.recordNote")}>
        <Ficha
          eyebrow={t("system.ficha.partyEyebrow")}
          title={seedParty.legal_name}
          badge={<StatusBadge kind="case" value="open" tone="neutral" label={t("system.ficha.partyBadge")} />}
          meta={[
            { label: t("system.ficha.rfc"), value: seedParty.tax_id ?? t("common.dash"), mono: true },
            { label: t("system.ficha.type"), value: t("system.ficha.typeLegal") },
            { label: t("system.ficha.contacts"), value: seedParty.contacts.map((contact) => contact.full_name).join(", ") },
            { label: t("system.ficha.openCases"), value: "1" },
          ]}
        />
      </Block>
      <Block title={t("system.ficha.compact")} note={t("system.ficha.compactNote")}>
        <Ficha compact title={seedCase.title} folio={seedCase.folio} status={seedCase.status} meta={meta} next={next} />
      </Block>
    </Section>
  );
}

// ── Steps ─────────────────────────────────────────────────────────────────

export function StepsSection() {
  const [selected, setSelected] = useState("identificacion");
  const sample = seedSteps.filter((step) => ["identificacion", "constancia_fiscal", "dictamen_credito", "firma_contrato"].includes(step.key));
  const withFulfills = seedSteps.find((step) => (step.config.fulfills ?? []).length > 0 && step.requires_review) ?? seedSteps[0];
  return (
    <Section id="steps">
      <Block title={t("system.steps.kinds")} note={t("system.steps.kindsNote")}>
        <div className="sys-grid">
          {STEP_KINDS.map((kind) => (
            <StepCard key={kind} name={tEnum("kind", kind)} kind={kind} assignee={assigneeLabel({ type: "manager" })} />
          ))}
        </div>
      </Block>
      <Block title={t("system.steps.states")} note={t("system.steps.statesNote")}>
        <div className="sys-grid">
          <Specimen label={t("system.steps.interactive")}>
            <div className="stack-2">
              {sample.map((step) => (
                <StepCard
                  key={step.key}
                  {...caseStepCardProps(step, DOC_LABELS, PARTY_ROLE_LABELS)}
                  selected={selected === step.key}
                  onSelect={() => setSelected(step.key)}
                />
              ))}
            </div>
          </Specimen>
          <Specimen label={t("system.steps.chips")}>
            <StepCard {...caseStepCardProps(withFulfills, DOC_LABELS, PARTY_ROLE_LABELS)} status={undefined} />
          </Specimen>
          <Specimen label={t("system.steps.error")}>
            <StepCard name={withFulfills.name} kind={withFulfills.kind} assignee={assigneeLabel({ type: "manager" })} hasError onSelect={() => undefined} />
          </Specimen>
          <Specimen label={t("system.steps.expanded")}>
            <StepCard {...caseStepCardProps(seedSteps[6], DOC_LABELS, PARTY_ROLE_LABELS)} id="sys-step-expanded">
              <p className="t-ui ink-2">{t("system.steps.expandedBody")}</p>
            </StepCard>
          </Specimen>
        </div>
      </Block>
    </Section>
  );
}

// ── Documents ─────────────────────────────────────────────────────────────

const DAY = 86_400_000;


export function DocumentsSection() {
  const [selected, setSelected] = useState("acta_constitutiva");
  const [preview, setPreview] = useState(false);
  const [now] = useState(() => Date.now());
  const acta = docByKey("acta_constitutiva");
  const csf = docByKey("csf_acreditado");
  const ine = docByKey("ine_representante");

  const variants = useMemo<{ label: string; doc: CaseDocument }[]>(
    () => [
      { label: tEnum("status.document", "valid"), doc: acta },
      { label: t("system.documents.versions"), doc: docByKey("estados_financieros") },
      { label: t("system.documents.soon"), doc: { ...ine, expires_at: new Date(now + 20 * DAY).toISOString().slice(0, 10) } },
      { label: tEnum("status.document", "expired"), doc: { ...ine, status: "expired", expires_at: new Date(now - 12 * DAY).toISOString().slice(0, 10) } },
      { label: t("system.documents.reused"), doc: { ...csf, reused_folio: seedCase.folio } },
      { label: tEnum("status.document", "in_review"), doc: { ...csf, status: "in_review" } },
      { label: tEnum("status.document", "rejected"), doc: { ...csf, status: "rejected" } },
      { label: tEnum("status.document", "waived"), doc: { ...csf, status: "waived" } },
      { label: tEnum("status.document", "pending"), doc: docByKey("contrato_credito") },
    ],
    [acta, csf, ine, now],
  );

  return (
    <Section id="documents">
      <Block title={t("system.documents.rows")} note={t("system.documents.rowsNote")}>
        <div className="sys-card sys-rows">
          {variants.map(({ label, doc }) => (
            <Specimen key={label} label={label} className="sys-specimen-flush">
              <DocumentRow doc={doc} />
            </Specimen>
          ))}
        </div>
      </Block>
      <Block title={t("system.documents.review")} note={t("system.documents.reviewNote")}>
        <div className="sys-card sys-rows">
          {[acta, csf].map((doc) => (
            <DocumentRow
              key={doc.key}
              doc={doc}
              selected={selected === doc.key}
              onClick={() => setSelected(doc.key)}
              actions={
                <>
                  <Button variant="secondary" size="compact">
                    {t("system.documents.validate")} <Kbd>A</Kbd>
                  </Button>
                  <Button variant="ghost" size="compact">
                    {t("system.documents.reject")} <Kbd>R</Kbd>
                  </Button>
                </>
              }
            >
              {selected === doc.key && <p className="t-small ink-2">{t("system.documents.selectedNote")}</p>}
            </DocumentRow>
          ))}
        </div>
      </Block>
      <Block title={t("system.documents.sources")} note={t("system.documents.sourcesNote")}>
        <div className="sys-grid">
          <Specimen label={t("system.documents.sourceDoc")}>
            <SourceRef doc={csf} confidence={0.96} fieldKey="razon_social" />
          </Specimen>
          <Specimen label={t("system.documents.sourceManual")}>
            <SourceRef confidence={null} />
          </Specimen>
          <Specimen label={t("system.documents.sourceNoConfidence")}>
            <SourceRef doc={acta} confidence={null} />
          </Specimen>
          <Specimen label={t("system.documents.previewLabel")}>
            <Button variant="secondary" size="compact" onClick={() => setPreview(true)}>
              {t("system.documents.previewOpen")}
            </Button>
          </Specimen>
        </div>
        <DocumentPreview open={preview} onOpenChange={setPreview} doc={csf} />
      </Block>
      <Block title={t("system.documents.thumbs")} note={t("system.documents.thumbsNote")}>
        <div className="sys-thumbs">
          <Specimen label={t("system.documents.thumbHighlight")}>
            <DocumentThumb label={csf.label} regions={csf.capture_meta?.regions} highlight={Object.keys(csf.capture_meta?.regions ?? {})} activeKey="razon_social" />
          </Specimen>
          <Specimen label={t("system.documents.thumbPlain")}>
            <DocumentThumb label={acta.label} />
          </Specimen>
          <Specimen label={t("system.documents.qr")}>
            <QrCode value={`https://folio.example/verificar/${seedCase.folio}`} size={112} label={t("verify.qrLabel")} />
          </Specimen>
        </div>
      </Block>
    </Section>
  );
}

// ── Conflict ──────────────────────────────────────────────────────────────

export function ConflictSection() {
  const field = seedFields.find((item) => item.conflict) ?? seedFields[0];
  const [chosen, setChosen] = useState<string | undefined>();
  const [note, setNote] = useState<string | undefined>();
  const resolvedCandidate = field.candidates[1];

  function use(id: string) {
    const discarded = field.candidates.find((candidate) => candidate.id !== id);
    setChosen(id);
    setNote(discardedNote(discarded?.document_label ?? t("ref.manual"), seedPeople.luis.full_name, new Date()));
  }
  function capture(value: string) {
    toast({ title: t("system.conflict.captured", { value }) });
  }

  return (
    <Section id="conflict">
      <Block
        title={t("system.conflict.open")}
        note={t("system.conflict.openNote")}
        action={
          chosen !== undefined ? (
            <Button
              variant="secondary"
              size="compact"
              onClick={() => {
                setChosen(undefined);
                setNote(undefined);
              }}
            >
              {t("system.conflict.reset")}
            </Button>
          ) : undefined
        }
      >
        <ConflictPanel field={field} documents={seedDocuments} onUse={use} onCapture={capture} chosenId={chosen} resolvedNote={note} />
      </Block>
      <div className="sys-grid sys-grid-2">
        <Block title={t("system.conflict.busy")}>
          <ConflictPanel field={field} documents={seedDocuments} onUse={() => undefined} onCapture={() => undefined} busy />
        </Block>
        <Block title={t("system.conflict.resolved")}>
          <ConflictPanel
            field={field}
            documents={seedDocuments}
            chosenId={resolvedCandidate.id}
            resolvedNote={discardedNote(field.candidates[0].document_label ?? t("ref.manual"), seedPeople.luis.full_name, "2026-11-28T14:32:00Z")}
          />
        </Block>
      </div>
    </Section>
  );
}

// ── Constancia ────────────────────────────────────────────────────────────

export function ConstanciaSection({ anchor, origin }: { anchor: Anchor | null; origin: string }) {
  const [kind, setKind] = useState<ConstanciaKind>("closure");
  const evidences = seedDocuments
    .filter((doc) => doc.sha256 && doc.issued_at)
    .map((doc) => ({ name: doc.label, date: doc.issued_at as string, sha256: doc.sha256 as string }));
  const ready = anchor !== null && origin !== "";
  return (
    <Section id="constancia">
      <Block
        title={t("system.constancia.title")}
        note={t("system.constancia.note")}
        action={
          <div className="row-wrap">
            <SegmentedControl
              label={t("system.constancia.kindLabel")}
              value={kind}
              onValueChange={setKind}
              options={(["closure", "acuse", "integrity"] as const).map((value) => ({ value, label: tEnum("constancia.kind", value) }))}
            />
            <Button variant="primary" size="compact" disabled={!ready} onClick={() => printConstancia(`${tEnum("constancia.kind", kind)} ${seedCase.folio}`)}>
              {t("system.constancia.download")}
            </Button>
          </div>
        }
      >
        {anchor && origin ? (
          <div className="sys-constancia">
            <Constancia
              kind={kind}
              orgName={SYSTEM_ORG_NAME}
              folio={seedCase.folio}
              hash={anchor.hash}
              issuedAt={anchor.at}
              verifyUrl={`${origin}/verificar/${seedCase.folio}/${anchor.hash}`}
              meta={[
                { label: t("system.ficha.folio"), value: seedCase.folio, mono: true },
                { label: t("system.ficha.holder"), value: seedParty.legal_name },
                { label: t("system.ficha.rfc"), value: seedParty.tax_id ?? t("common.dash"), mono: true },
                { label: t("system.ficha.manager"), value: seedCase.manager?.full_name },
              ]}
              body={<p>{tEnum("system.constancia.body", kind, { folio: seedCase.folio, org: SYSTEM_ORG_NAME, holder: seedParty.legal_name, n: evidences.length })}</p>}
              evidences={evidences}
            />
          </div>
        ) : (
          <p className="t-small ink-2" role="status">
            {t("common.loading")}
          </p>
        )}
      </Block>
    </Section>
  );
}
