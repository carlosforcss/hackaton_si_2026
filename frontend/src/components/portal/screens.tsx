import { Circle, CircleCheck } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { t } from "../../i18n";
import { ApiRequestError } from "../../lib/api";
import { formatDateLong, formatTime } from "../../lib/format";
import type { SandboxAcuse } from "../../lib/sandbox";
import { errorText } from "../errorMessage";
import { Constancia, printConstancia } from "../domain/Constancia";
import { QrCode } from "../domain/QrCode";
import { Foliado } from "../moments/Foliado";
import { Button, Icon, Identifier } from "../ui";
import { PhotoRejected, sha256Bytes } from "./api";
import { SignatureCanvas, type SignatureHandle } from "./SignatureCanvas";

export type PortalPhoto = { url: string; sha256: string };
export type TaskKey = "identification" | "address" | "signature";
export const TASKS: TaskKey[] = ["identification", "address", "signature"];

function uploadErrorText(error: unknown): string {
  if (error instanceof PhotoRejected) return t(`portal.error.${error.reason}`);
  // A body over the proxy limit is rejected by nginx without a JSON error body.
  if (error instanceof ApiRequestError && error.status === 413 && error.code === "http.413") return t("portal.error.tooLarge");
  return errorText(error);
}

function BackLink({ onBack }: { onBack: () => void }) {
  return (
    <Button variant="ghost" size="large" onClick={onBack}>
      {t("portal.back")}
    </Button>
  );
}

// ── Bienvenida ────────────────────────────────────────────────────────────

type WelcomeProps = {
  organization: string;
  request: string;
  contactName: string | null;
  done: Record<TaskKey, boolean>;
  hasAcuse: boolean;
  onStart: (task: TaskKey) => void;
  onViewAcuse: () => void;
};

export function WelcomeScreen({ organization, request, contactName, done, hasAcuse, onStart, onViewAcuse }: WelcomeProps) {
  const missingDocuments = [done.identification, done.address].filter((value) => !value).length;
  const next = TASKS.find((task) => !done[task]);
  const summary =
    missingDocuments === 1
      ? t("portal.welcome.missingOne")
      : missingDocuments > 1
        ? t("portal.welcome.missingMany", { n: missingDocuments })
        : !done.signature
          ? t("portal.welcome.onlySignature")
          : t("portal.welcome.allDone");
  const firstName = contactName?.split(" ")[0];
  const started = TASKS.some((task) => done[task]);

  return (
    <div className="portal-screen stack-5">
      <div className="stack-3">
        <h1 className="portal-title">{t("portal.welcome.title")}</h1>
        {firstName && <p className="t-body-lg">{t("portal.welcome.greeting", { name: firstName })}</p>}
        <p className="t-body ink-2">{t("portal.welcome.intro", { org: organization, request })}</p>
      </div>
      <section className="stack-3" aria-labelledby="portal-tasks">
        <h2 id="portal-tasks" className="t-h3">
          {summary}
        </h2>
        <ul className="portal-tasks" aria-label={t("portal.welcome.tasks")}>
          {TASKS.map((task) => (
            <li key={task} className="portal-task" data-done={done[task] || undefined}>
              <Icon icon={done[task] ? CircleCheck : Circle} size={20} />
              <span>{done[task] ? t(`portal.task.${task}.done`) : t(`portal.task.${task}`)}</span>
              {!done[task] && <span className="portal-task-state t-small ink-3">{t("portal.welcome.pending")}</span>}
            </li>
          ))}
        </ul>
      </section>
      {next ? (
        <Button variant="primary" size="large" className="portal-action" onClick={() => onStart(next)}>
          {started ? t("portal.welcome.continue") : t("portal.welcome.start")}
        </Button>
      ) : (
        hasAcuse && (
          <Button variant="primary" size="large" className="portal-action" onClick={onViewAcuse}>
            {t("portal.welcome.viewAcuse")}
          </Button>
        )
      )}
    </div>
  );
}

// ── Identificación y comprobante de domicilio ─────────────────────────────

type PhotoScreenProps = {
  task: "identification" | "address";
  photo: PortalPhoto | null;
  onSubmit: (file: File) => Promise<void>;
  onContinue: () => void;
  onBack: () => void;
};

export function PhotoScreen({ task, photo, onSubmit, onContinue, onBack }: PhotoScreenProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function choose(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit(file);
    } catch (failure) {
      setError(uploadErrorText(failure));
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="portal-screen stack-5">
      <div className="stack-3">
        <h1 className="portal-title">{t(`portal.${task}.title`)}</h1>
        <p className="t-body ink-2">{t(`portal.${task}.instruction`)}</p>
      </div>
      <div className="portal-frame" data-shape={task === "identification" ? "card" : "page"} role="group" aria-label={t("portal.photo.guide")}>
        {photo ? (
          <img className="portal-frame-photo" src={photo.url} alt={t("portal.photo.preview")} />
        ) : (
          <>
            <span className="portal-corner portal-corner-tl" aria-hidden="true" />
            <span className="portal-corner portal-corner-tr" aria-hidden="true" />
            <span className="portal-corner portal-corner-bl" aria-hidden="true" />
            <span className="portal-corner portal-corner-br" aria-hidden="true" />
          </>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        tabIndex={-1}
        onChange={(event) => void choose(event.target.files?.[0])}
      />
      <p className="portal-status t-body" role="status" aria-live="polite">
        {busy ? t("portal.photo.sendingStatus") : photo ? t("portal.photo.received") : null}
      </p>
      {photo && !busy && (
        <p className="t-small ink-2 row-wrap">
          <span>{t("portal.photo.hash")}</span>
          <Identifier value={photo.sha256} hash />
        </p>
      )}
      {error && (
        <p className="portal-error t-body" role="alert">
          {error}
        </p>
      )}
      <div className="stack-3">
        {photo ? (
          <Button variant="primary" size="large" className="portal-action" onClick={onContinue} disabled={busy}>
            {t("portal.next")}
          </Button>
        ) : (
          <Button
            variant="primary"
            size="large"
            className="portal-action"
            loading={busy}
            onClick={() => inputRef.current?.click()}
          >
            {t(`portal.${task}.take`)}
          </Button>
        )}
        <BackLink onBack={onBack} />
      </div>
    </div>
  );
}

// ── Firma ─────────────────────────────────────────────────────────────────

type SignatureScreenProps = {
  /** Receives the PNG of the signature and its SHA-256; resolves when the acuse is ready. */
  onSign: (sha256: string) => Promise<void>;
  onBack: () => void;
};

export function SignatureScreen({ onSign, onBack }: SignatureScreenProps) {
  const handle = useRef<SignatureHandle>(null);
  const [hasInk, setHasInk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function sign() {
    setBusy(true);
    setError(null);
    try {
      const blob = await handle.current?.toBlob();
      if (!blob) throw new Error("signature");
      await onSign(await sha256Bytes(await blob.arrayBuffer()));
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  }

  return (
    <div className="portal-screen stack-5">
      <div className="stack-3">
        <h1 className="portal-title">{t("portal.signature.title")}</h1>
        <p className="t-body ink-2">{t("portal.signature.instruction")}</p>
      </div>
      <SignatureCanvas ref={handle} label={t("portal.signature.canvas")} onInkChange={setHasInk} disabled={busy} />
      <p className="t-small ink-2">{t("portal.signature.consent")}</p>
      {error && (
        <p className="portal-error t-body" role="alert">
          {error}
        </p>
      )}
      <div className="stack-3">
        <Button variant="primary" size="large" className="portal-action" disabled={!hasInk} loading={busy} onClick={() => void sign()}>
          {t("portal.signature.sign")}
        </Button>
        <Button
          variant="secondary"
          size="large"
          className="portal-action"
          disabled={!hasInk || busy}
          onClick={() => handle.current?.clear()}
        >
          {t("portal.signature.clear")}
        </Button>
        <BackLink onBack={onBack} />
      </div>
    </div>
  );
}

// ── Acuse ─────────────────────────────────────────────────────────────────

type AcuseScreenProps = {
  acuse: SandboxAcuse;
  organization: string;
  orgLogo?: string;
  request: string;
  contactName: string | null;
  /** Foliado replays only when this changes. */
  play: number;
};

export function AcuseScreen({ acuse, organization, orgLogo, request, contactName, play }: AcuseScreenProps) {
  const verifyUrl = `${window.location.origin}/verificar/${encodeURIComponent(acuse.folio)}/${acuse.hash}`;
  const signer = contactName ?? t("portal.acuse.signerFallback");
  const kindTitle = `${t("constancia.kind.acuse")} ${acuse.folio}`;
  const meta: { label: string; value: ReactNode; mono?: boolean }[] = [
    { label: t("portal.acuse.meta.organization"), value: organization },
    { label: t("portal.acuse.meta.signer"), value: signer },
    { label: t("portal.acuse.meta.request"), value: request },
    { label: t("portal.acuse.folio"), value: acuse.folio, mono: true },
  ];

  return (
    <div className="portal-screen stack-5">
      <div className="stack-3">
        <h1 className="portal-title">{t("portal.acuse.title")}</h1>
        <p className="t-body ink-2">{t("portal.acuse.intro")}</p>
      </div>
      <section className="portal-acuse stack-4" aria-label={t("constancia.kind.acuse")}>
        <div className="stack-2">
          <span className="t-small ink-2">{t("portal.acuse.folio")}</span>
          <span className="portal-folio">
            <Foliado folio={acuse.folio} play={play} />
          </span>
          <span className="t-small ink-2">
            {t("portal.acuse.issued", { date: formatDateLong(acuse.issued_at), time: formatTime(acuse.issued_at) })}
          </span>
        </div>
        <div className="stack-2">
          <h2 className="t-h3">{t("portal.acuse.files")}</h2>
          <ul className="portal-files">
            {acuse.files.map((file) => (
              <li key={`${file.name}-${file.sha256}`} className="portal-file">
                <span>{file.name}</span>
                <Identifier value={file.sha256} hash />
              </li>
            ))}
          </ul>
        </div>
        <div className="portal-qr">
          <QrCode value={verifyUrl} size={128} label={t("portal.acuse.qr")} />
          <div className="stack-2">
            <span className="t-small ink-2">{t("portal.acuse.hash")}</span>
            <Identifier value={acuse.hash} hash />
          </div>
        </div>
      </section>
      <Button variant="primary" size="large" className="portal-action" onClick={() => printConstancia(kindTitle)}>
        {t("portal.acuse.download")}
      </Button>
      <Constancia
        kind="acuse"
        className="portal-constancia"
        orgName={organization}
        orgLogo={orgLogo}
        folio={acuse.folio}
        hash={acuse.hash}
        issuedAt={acuse.issued_at}
        meta={meta}
        body={<p>{t("portal.acuse.body", { org: organization, name: signer })}</p>}
        evidences={acuse.files.map((file) => ({ name: file.name, date: acuse.issued_at, sha256: file.sha256 }))}
        verifyUrl={verifyUrl}
      />
    </div>
  );
}
