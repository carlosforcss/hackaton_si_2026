import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { t, type MessageKey } from "../../i18n";
import type { AgentMessage } from "../../lib/agent";
import { Button, Skeleton, Textarea } from "../ui";

const STARTERS = [1, 2, 3] as const;
const PLANNING_STEPS = 4;
const PLANNING_INTERVAL_MS = 4000;
const MAX_LENGTH = 4000;

type Props = {
  messages: AgentMessage[];
  /** The user message whose reply has not arrived yet. */
  pending: string | null;
  ready: boolean;
  /** A plan is being generated: the composer gives way to a status line. */
  planning: boolean;
  error: string | null;
  /** Resolves true when the turn succeeded; on false the typed text is restored. */
  onSend: (content: string) => Promise<boolean>;
  onGenerate: () => void;
};

function Bubble({ role, children }: { role: AgentMessage["role"]; children: string }) {
  return (
    <div className="agent-msg" data-role={role}>
      <span className="visually-hidden">{t(`agent.role.${role}`)}</span>
      <p className="agent-bubble t-body">{children}</p>
    </div>
  );
}

function PlanningStatus() {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setIndex((current) => (current + 1) % PLANNING_STEPS), PLANNING_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div className="agent-planning stack-3">
      <p role="status" className="t-ui">
        {t(`agent.planning.${index + 1}` as MessageKey)}
      </p>
      <Skeleton rows={4} />
    </div>
  );
}

export function Conversation({ messages, pending, ready, planning, error, onSend, onGenerate }: Props) {
  const [draft, setDraft] = useState("");
  const inputId = useId();
  const hintId = `${inputId}-hint`;
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const busy = pending !== null;

  // Keep the newest message in view.
  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages.length, pending, planning]);

  async function submit() {
    const content = draft.trim();
    if (!content || busy) return;
    setDraft("");
    const sent = await onSend(content);
    if (!sent) setDraft((current) => current || content);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    void submit();
  }

  function pickStarter(index: (typeof STARTERS)[number]) {
    setDraft(t(`agent.starter.${index}.text` as MessageKey));
    inputRef.current?.focus();
  }

  return (
    <div className="agent-conversation stack-4">
      <div ref={logRef} role="log" aria-live="polite" aria-label={t("agent.log")} tabIndex={0} className="agent-log">
        <Bubble role="assistant">{t("agent.greeting")}</Bubble>
        {messages.map((message, index) => (
          <Bubble key={index} role={message.role}>
            {message.content}
          </Bubble>
        ))}
        {pending !== null && <Bubble role="user">{pending}</Bubble>}
      </div>

      {planning ? (
        <PlanningStatus />
      ) : (
        <>
          {messages.length === 0 && pending === null && (
            <ul className="agent-starters" aria-label={t("agent.starter.label")}>
              {STARTERS.map((index) => (
                <li key={index}>
                  <Button size="compact" onClick={() => pickStarter(index)}>
                    {t(`agent.starter.${index}` as MessageKey)}
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <form
            className="agent-composer stack-3"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <label htmlFor={inputId} className="visually-hidden">
              {t("agent.composer.label")}
            </label>
            <Textarea
              id={inputId}
              ref={inputRef}
              rows={3}
              value={draft}
              maxLength={MAX_LENGTH}
              readOnly={busy}
              placeholder={t("agent.composer.placeholder")}
              aria-describedby={hintId}
              aria-invalid={error ? true : undefined}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={onKeyDown}
            />
            <p id={hintId} className="t-small ink-3">
              {t("agent.composer.hint")}
            </p>
            {error && (
              <p className="field-error" role="alert">
                {error}
              </p>
            )}
            <div className="agent-actions">
              <Button type="submit" variant="secondary" loading={busy} disabled={!busy && draft.trim() === ""}>
                {t("agent.send")}
              </Button>
              {ready ? (
                <Button variant="primary" disabled={busy} onClick={onGenerate}>
                  {t("agent.generate")}
                </Button>
              ) : (
                messages.length > 0 && (
                  <Button variant="ghost" disabled={busy} onClick={onGenerate}>
                    {t("agent.generateEarly")}
                  </Button>
                )
              )}
            </div>
          </form>
        </>
      )}
    </div>
  );
}
