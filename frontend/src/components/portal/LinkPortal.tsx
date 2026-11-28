import { useRef, useState } from "react";
import { t } from "../../i18n";
import { ApiRequestError } from "../../lib/api";
import { formatDateLong } from "../../lib/format";
import {
  decidePortalStep,
  fetchPortal,
  portalFileUrl,
  uploadPortalDocument,
  type Decision,
  type PortalData,
  type PortalDocument,
  type PortalTask,
} from "../../lib/portal";
import { errorText } from "../errorMessage";
import { Button, Field, Textarea } from "../ui";

const MAX_FILE_BYTES = 15 * 1024 * 1024;

function failure(error: unknown): string {
  // A body over the proxy limit is rejected by nginx without a JSON error body.
  if (error instanceof ApiRequestError && error.status === 413 && error.code === "http.413") return t("portal.link.tooLarge");
  return errorText(error);
}

function show(value: unknown): string {
  if (typeof value === "boolean") return value ? t("portal.link.yes") : t("portal.link.no");
  if (value !== null && typeof value === "object") return JSON.stringify(value);
  return String(value ?? "—");
}

type Props = { token: string; initial: PortalData };

/** What a person with a personal link sees: their own tasks only, in the words of the person, not of the process. */
export function LinkPortal({ token, initial }: Props) {
  const [data, setData] = useState(initial);
  const refresh = async () => setData(await fetchPortal(token));
  const pending = data.tasks.some((task) => task.open);

  return (
    <div className="portal-screen stack-5">
      <div className="stack-2">
        <h1 className="portal-title">{t("portal.pageTitle")}</h1>
        <p className="t-body">{t("portal.link.hello", { name: data.participant.split(" ")[0] })}</p>
        <p className="t-body ink-2">{t("portal.link.intro", { org: data.organization, title: data.case.title })}</p>
      </div>

      {!pending && <p className="t-body ink-2">{t("portal.link.nothing")}</p>}

      <div className="portal-tasks">
        {data.tasks.map((task) => (
          <TaskCard key={task.key} token={token} task={task} onChanged={refresh} />
        ))}
      </div>

      <p className="t-small ink-3">{t("portal.link.expires", { date: formatDateLong(data.expires_at) })}</p>
    </div>
  );
}

function TaskCard({ token, task, onChanged }: { token: string; task: PortalTask; onChanged: () => Promise<void> }) {
  const done = task.status === "completed";
  return (
    <section className="portal-link-task stack-3" data-done={done ? "" : undefined}>
      <div className="row-wrap">
        <h2 className="portal-link-heading">{task.name}</h2>
        {done && <span className="portal-task-state t-small ink-2">{t("portal.link.done")}</span>}
      </div>

      {!done && !task.open && <p className="t-small ink-2">{t("portal.link.waiting")}</p>}
      {task.mode === "other" && !done && task.open && <p className="t-small ink-2">{t("portal.link.other")}</p>}

      {task.fields.length > 0 && (
        <dl className="portal-link-fields">
          {task.fields.map((field) => (
            <div key={field.label}>
              <dt className="t-small ink-2">{field.label}</dt>
              <dd>{show(field.value)}</dd>
            </div>
          ))}
        </dl>
      )}

      {task.documents.length > 0 && (
        <ul className="portal-link-docs">
          {task.documents.map((doc) => (
            <DocumentRow key={doc.key} token={token} doc={doc} onChanged={onChanged} />
          ))}
        </ul>
      )}

      {task.mode === "decision" && task.open && <DecisionForm token={token} task={task} onChanged={onChanged} />}
    </section>
  );
}

function DocumentRow({ token, doc, onChanged }: { token: string; doc: PortalDocument; onChanged: () => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function pick(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setError(t("portal.link.tooLarge"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await uploadPortalDocument(token, doc.key, file);
      await onChanged();
      setSent(true);
    } catch (caught) {
      setError(failure(caught));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <li className="portal-link-doc stack-2">
      <div className="row-wrap">
        <span className="t-ui">{doc.label}</span>
        <span className="portal-task-state t-small ink-2">{t(`portal.link.doc.${doc.status}`)}</span>
      </div>
      {doc.note && <p className="t-small portal-error">{t("portal.link.reason", { note: doc.note })}</p>}
      {doc.has_file && (
        <a className="t-small" href={portalFileUrl(token, doc.key)} target="_blank" rel="noreferrer">
          {t("portal.link.view")}
        </a>
      )}
      {doc.can_upload && (
        <>
          <input
            ref={input}
            type="file"
            hidden
            accept="application/pdf,image/jpeg,image/png,image/webp"
            onChange={(event) => void pick(event.target.files?.[0])}
          />
          <Button
            variant={doc.status === "rejected" ? "secondary" : "primary"}
            size="large"
            className="portal-action"
            loading={busy}
            onClick={() => input.current?.click()}
          >
            {busy ? t("portal.link.sending") : doc.status === "rejected" ? t("portal.link.chooseAgain") : t("portal.link.choose")}
          </Button>
          <p className="t-small ink-3">{t("portal.link.formats")}</p>
        </>
      )}
      {error && (
        <p className="portal-error t-small" role="alert">
          {error}
        </p>
      )}
      {sent && !error && doc.status === "in_review" && (
        <p className="t-small ink-2" role="status">
          {t("portal.link.sent")}
        </p>
      )}
    </li>
  );
}

function DecisionForm({ token, task, onChanged }: { token: string; task: PortalTask; onChanged: () => Promise<void> }) {
  const [choice, setChoice] = useState<Decision | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(decision: Decision) {
    setBusy(true);
    setError(null);
    try {
      await decidePortalStep(token, task.key, decision, note.trim());
      await onChanged();
    } catch (caught) {
      setError(failure(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack-3">
      {choice === null ? (
        <div className="stack-2">
          {task.options.includes("approve") && (
            <Button variant="primary" size="large" className="portal-action" loading={busy} onClick={() => void send("approve")}>
              {t("portal.link.decision.approve")}
            </Button>
          )}
          {task.options
            .filter((option) => option !== "approve")
            .map((option) => (
              <Button key={option} size="large" className="portal-action" onClick={() => setChoice(option)}>
                {t(`portal.link.decision.${option}`)}
              </Button>
            ))}
        </div>
      ) : (
        <form
          className="stack-3"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void send(choice);
          }}
        >
          <Field label={t("portal.link.decision.note")}>
            {(control) => <Textarea {...control} value={note} rows={3} onChange={(event) => setNote(event.target.value)} />}
          </Field>
          <Button type="submit" variant="primary" size="large" className="portal-action" loading={busy} disabled={!note.trim()}>
            {t("portal.link.decision.send")}
          </Button>
          <Button variant="ghost" size="large" className="portal-action" onClick={() => setChoice(null)}>
            {t("portal.link.decision.cancel")}
          </Button>
        </form>
      )}
      {error && (
        <p className="portal-error t-small" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
