import { ArrowUp, Landmark, Truck, UserPlus, type LucideIcon } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { t, type MessageKey } from "../../i18n";
import type { AgentMessage } from "../../lib/agent";
import { Button, Icon, Textarea } from "../ui";
import { AgentOrb } from "./AgentOrb";
import { PlanningStage } from "./PlanningStage";
import { Typewriter } from "./Typewriter";

const STARTERS: { index: 1 | 2 | 3; icon: LucideIcon }[] = [
  { index: 1, icon: Landmark },
  { index: 2, icon: Truck },
  { index: 3, icon: UserPlus },
];
const MAX_LENGTH = 4000;

type Props = {
  messages: AgentMessage[];
  /** The user message whose reply has not arrived yet. */
  pending: string | null;
  ready: boolean;
  /** A plan is being generated: the composer gives way to the planning stage. */
  planning: boolean;
  error: string | null;
  /** Resolves true when the turn succeeded; on false the typed text is restored. */
  onSend: (content: string) => Promise<boolean>;
  onGenerate: () => void;
};

function Bubble({ role, children }: { role: AgentMessage["role"]; children: ReactNode }) {
  return (
    <div className="agent-msg" data-role={role}>
      <span className="visually-hidden">{t(`agent.role.${role}`)}</span>
      {role === "assistant" && <AgentOrb size="sm" />}
      <p className="agent-bubble t-body">{children}</p>
    </div>
  );
}

function Thinking() {
  return (
    <div className="agent-msg" data-role="assistant">
      <AgentOrb size="sm" state="thinking" />
      <p className="agent-bubble agent-dots" role="status" aria-label={t("agent.thinking")}>
        <span />
        <span />
        <span />
      </p>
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
  // Messages that were already there when this view mounted (a restored session) are not typed out again.
  const settled = useRef(messages.length);

  // Keep the newest message in view.
  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTo({ top: log.scrollHeight, behavior: "smooth" });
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

  function pickStarter(index: 1 | 2 | 3) {
    setDraft(t(`agent.starter.${index}.text` as MessageKey));
    inputRef.current?.focus();
  }

  const empty = messages.length === 0 && pending === null;

  return (
    <div className="agent-panel" data-busy={busy || planning ? "" : undefined} data-planning={planning ? "" : undefined}>
      <header className="agent-hero">
        <AgentOrb state={busy || planning ? "thinking" : "idle"} size="lg" />
        <div className="stack-2">
          <p className="agent-hero-title">{t("agent.hero.title")}</p>
          <p className="t-small ink-2">{t("agent.hero.subtitle")}</p>
        </div>
      </header>

      <div ref={logRef} role="log" aria-live="polite" aria-label={t("agent.log")} tabIndex={0} className="agent-log">
        <Bubble role="assistant">
          <Typewriter text={t("agent.greeting")} animate={messages.length === 0 && settled.current === 0} />
        </Bubble>
        {messages.map((message, index) => (
          <Bubble key={index} role={message.role}>
            <Typewriter
              text={message.content}
              animate={message.role === "assistant" && index >= settled.current && index === messages.length - 1}
            />
          </Bubble>
        ))}
        {pending !== null && (
          <>
            <Bubble role="user">{pending}</Bubble>
            <Thinking />
          </>
        )}
      </div>

      {planning ? (
        <PlanningStage />
      ) : (
        <>
          {empty && (
            <ul className="agent-starters" aria-label={t("agent.starter.label")}>
              {STARTERS.map(({ index, icon }, position) => (
                <li key={index} style={{ "--i": position } as React.CSSProperties}>
                  <button type="button" className="agent-starter" onClick={() => pickStarter(index)}>
                    <span className="agent-starter-icon">
                      <Icon icon={icon} size={20} />
                    </span>
                    <span className="t-ui">{t(`agent.starter.${index}` as MessageKey)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form
            className="agent-composer"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <label htmlFor={inputId} className="visually-hidden">
              {t("agent.composer.label")}
            </label>
            <div className="agent-input">
              <Textarea
                id={inputId}
                ref={inputRef}
                rows={2}
                value={draft}
                maxLength={MAX_LENGTH}
                readOnly={busy}
                placeholder={t("agent.composer.placeholder")}
                aria-describedby={hintId}
                aria-invalid={error ? true : undefined}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={onKeyDown}
              />
              <Button
                type="submit"
                variant="primary"
                icon={ArrowUp}
                loading={busy}
                disabled={!busy && draft.trim() === ""}
                aria-label={t("agent.send")}
              />
            </div>
            <p id={hintId} className="t-small ink-3">
              {t("agent.composer.hint")}
            </p>
            {error && (
              <p className="field-error" role="alert">
                {error}
              </p>
            )}
            {(ready || messages.length > 0) && (
              <div className="agent-actions">
                {ready ? (
                  <Button variant="primary" size="large" className="agent-generate" disabled={busy} onClick={onGenerate}>
                    {t("agent.generate")}
                  </Button>
                ) : (
                  <Button variant="ghost" disabled={busy} onClick={onGenerate}>
                    {t("agent.generateEarly")}
                  </Button>
                )}
              </div>
            )}
          </form>
        </>
      )}
    </div>
  );
}
