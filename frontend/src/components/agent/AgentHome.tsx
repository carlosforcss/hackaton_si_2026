import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useReducer } from "react";
import { t } from "../../i18n";
import {
  agentApply,
  agentInterview,
  agentPlan,
  type AgentMessage,
  type AgentPlan,
  type AppliedPlan,
} from "../../lib/agent";
import { toast } from "../../lib/toast";
import { useMe } from "../../lib/useMe";
import { errorText } from "../errorMessage";
import { Providers } from "../Providers";
import { AppShell } from "../shell/AppShell";
import { PageHeader } from "../shell/PageHeader";
import { Button, EmptyState, Skeleton } from "../ui";
import { Conversation } from "./Conversation";
import { PlanResult } from "./PlanResult";
import { PlanReview } from "./PlanReview";

type Stage = "interview" | "planning" | "review" | "applying" | "done";

type Saved = {
  stage: Stage;
  messages: AgentMessage[];
  ready: boolean;
  planId: string | null;
  plan: AgentPlan | null;
  result: AppliedPlan | null;
};

type State = Saved & {
  /** False until sessionStorage has been read in an effect, so the prerendered HTML matches. */
  hydrated: boolean;
  /** The user message whose reply is in flight; never persisted. */
  pending: string | null;
  /** Translated message of the last failed request. */
  error: string | null;
};

type Action =
  | { type: "restore"; saved: Saved | null }
  | { type: "sending"; content: string }
  | { type: "replied"; content: string; reply: string; ready: boolean }
  | { type: "planning" }
  | { type: "planned"; planId: string; plan: AgentPlan }
  | { type: "applying" }
  | { type: "applied"; result: AppliedPlan }
  | { type: "failed"; error: string }
  | { type: "reset" };

const STORAGE_KEY = "folio.agent";

const EMPTY: Saved = { stage: "interview", messages: [], ready: false, planId: null, plan: null, result: null };

const INITIAL: State = { ...EMPTY, hydrated: false, pending: null, error: null };

function reduce(state: State, action: Action): State {
  switch (action.type) {
    case "restore":
      return { ...state, ...(action.saved ?? EMPTY), hydrated: true };
    case "sending":
      return { ...state, pending: action.content, error: null };
    case "replied":
      return {
        ...state,
        messages: [
          ...state.messages,
          { role: "user", content: action.content },
          { role: "assistant", content: action.reply },
        ],
        ready: action.ready,
        pending: null,
      };
    case "planning":
      return { ...state, stage: "planning", error: null };
    case "planned":
      return { ...state, stage: "review", planId: action.planId, plan: action.plan, error: null };
    case "applying":
      return { ...state, stage: "applying", error: null };
    case "applied":
      return { ...state, stage: "done", result: action.result, error: null };
    case "failed":
      // A failed plan goes back to the conversation; a failed apply back to the review.
      return {
        ...state,
        pending: null,
        error: action.error,
        stage: state.stage === "planning" ? "interview" : state.stage === "applying" ? "review" : state.stage,
      };
    case "reset":
      return { ...INITIAL, hydrated: true };
  }
}

/** A reload never resumes a pending request, so in-flight stages are stored as the stage they came from. */
function serialize(state: State): string | null {
  if (state.stage === "interview" && state.messages.length === 0) return null;
  const stage: Stage = state.stage === "planning" ? "interview" : state.stage === "applying" ? "review" : state.stage;
  const saved: Saved = {
    stage,
    messages: state.messages,
    ready: state.ready,
    planId: state.planId,
    plan: state.plan,
    result: state.result,
  };
  return JSON.stringify(saved);
}

function readSaved(storageKey: string): Saved | null {
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return null;
    const saved = JSON.parse(raw) as Partial<Saved>;
    if (!Array.isArray(saved.messages)) return null;
    const base = { messages: saved.messages, ready: saved.ready === true };
    if (saved.stage === "review" && saved.plan && saved.planId) {
      return { ...EMPTY, ...base, stage: "review", plan: saved.plan, planId: saved.planId };
    }
    if (saved.stage === "done" && saved.plan && saved.result) {
      return { ...EMPTY, ...base, stage: "done", plan: saved.plan, planId: saved.planId ?? null, result: saved.result };
    }
    return { ...EMPTY, ...base };
  } catch {
    return null;
  }
}

export default function AgentHome() {
  return (
    <Providers>
      <AppShell width="list">
        <AgentGate />
      </AppShell>
    </Providers>
  );
}

function AgentGate() {
  const me = useMe();
  if (me.isPending) {
    return (
      <div className="agent-column">
        <Skeleton rows={3} />
      </div>
    );
  }
  if (!me.data?.is_admin) {
    return (
      <EmptyState
        title={t("agent.adminOnly")}
        secondary={<Button href="/pendientes">{t("agent.adminOnly.action")}</Button>}
      />
    );
  }
  return <AgentFlow />;
}

export type EmbeddedAgent = {
  /** Session key of this user's flow, so another organization in the same tab never sees it. */
  storageKey: string;
  /** The plan was applied: the caller records it. */
  onApplied: (plan: AgentPlan, result: AppliedPlan) => void;
  /** "Continuar" on the result screen, the only way on. */
  onContinue: () => void;
};

/** The agent flow. `embedded` (onboarding) drops the page header and hands control back after the plan is applied. */
export function AgentFlow({ embedded }: { embedded?: EmbeddedAgent }) {
  const queryClient = useQueryClient();
  const [state, dispatch] = useReducer(reduce, INITIAL);
  const storageKey = embedded?.storageKey ?? STORAGE_KEY;

  useEffect(() => dispatch({ type: "restore", saved: readSaved(storageKey) }), [storageKey]);

  useEffect(() => {
    if (!state.hydrated) return;
    try {
      const serialized = serialize(state);
      if (serialized === null) sessionStorage.removeItem(storageKey);
      else sessionStorage.setItem(storageKey, serialized);
    } catch {
      // Storage unavailable or full: the flow still works, it just is not restored on reload.
    }
  }, [state, storageKey]);

  async function send(content: string): Promise<boolean> {
    dispatch({ type: "sending", content });
    try {
      const { reply, ready } = await agentInterview([...state.messages, { role: "user", content }]);
      dispatch({ type: "replied", content, reply, ready });
      return true;
    } catch (error) {
      dispatch({ type: "failed", error: errorText(error) });
      return false;
    }
  }

  async function generate() {
    dispatch({ type: "planning" });
    try {
      const { plan_id, plan } = await agentPlan(state.messages);
      dispatch({ type: "planned", planId: plan_id, plan });
    } catch (error) {
      dispatch({ type: "failed", error: errorText(error) });
    }
  }

  async function revise(feedback: string): Promise<string | null> {
    try {
      const { plan_id, plan } = await agentPlan(state.messages, state.planId ?? undefined, feedback);
      dispatch({ type: "planned", planId: plan_id, plan });
      return null;
    } catch (error) {
      return errorText(error);
    }
  }

  async function apply() {
    if (!state.planId) return;
    dispatch({ type: "applying" });
    try {
      const result = await agentApply(state.planId);
      dispatch({ type: "applied", result });
      if (state.plan) embedded?.onApplied(state.plan, result);
      void queryClient.invalidateQueries({ queryKey: ["case-types"] });
      void queryClient.invalidateQueries({ queryKey: ["document-types"] });
      toast({ title: t("agent.result.toast") });
    } catch (error) {
      dispatch({ type: "failed", error: errorText(error) });
    }
  }

  if (!state.hydrated) {
    return (
      <div className="agent-column">
        <Skeleton rows={3} />
      </div>
    );
  }

  const reviewing = (state.stage === "review" || state.stage === "applying") && state.plan !== null;
  const done = state.stage === "done" && state.plan && state.result;
  // Each stage enters with its own animation, restarted whenever the stage changes.
  const stageKey = done ? "done" : reviewing ? "review" : "interview";

  return (
    <div className="agent-page agent-shell">
      <div className="agent-aurora" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      {!embedded && !done && <PageHeader title={t("agent.title")} description={t("agent.description")} />}
      <div key={stageKey} className="agent-stage-in">
        {done && state.plan && state.result ? (
          <PlanResult
            plan={state.plan}
            result={state.result}
            onReset={() => dispatch({ type: "reset" })}
            onContinue={
              embedded
                ? () => {
                    dispatch({ type: "reset" });
                    embedded.onContinue();
                  }
                : undefined
            }
          />
        ) : reviewing && state.plan ? (
          <PlanReview
            plan={state.plan}
            applying={state.stage === "applying"}
            error={state.error}
            onApply={() => void apply()}
            onRevise={revise}
            onDiscard={() => dispatch({ type: "reset" })}
          />
        ) : (
          <div className="agent-column">
            <Conversation
              messages={state.messages}
              pending={state.pending}
              ready={state.ready}
              planning={state.stage === "planning"}
              error={state.error}
              onSend={send}
              onGenerate={() => void generate()}
            />
          </div>
        )}
      </div>
    </div>
  );
}
