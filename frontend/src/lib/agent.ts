// Agent home API: interview turn, plan generation, apply. The plan is stored server-side; apply only takes its id.
import { apiFetch } from "./api";
import type { FlowDefinition } from "./definition";

export type AgentMessage = { role: "user" | "assistant"; content: string };

export type PlanDocumentType = {
  key: string;
  name: string;
  description: string;
  applies_to: ("individual" | "legal_entity")[];
  ownership: "party" | "case";
  max_age_days: number | null;
  has_expiry: boolean;
};

export type AgentPlan = {
  summary: string;
  narrative: string[];
  key: string;
  folio_prefix: string;
  new_document_types: PlanDocumentType[];
  existing_document_types: { key: string; name: string }[];
  definition: FlowDefinition;
};

export type AppliedPlan = {
  case_type_id: string;
  key: string;
  version_id: string;
  created_document_types: string[];
  reused_document_types: string[];
};

/** The API accepts at most 24 messages; a longer conversation sends its most recent turns. */
const MAX_MESSAGES = 24;

export const agentInterview = (messages: AgentMessage[]) =>
  apiFetch<{ reply: string; ready: boolean }>("/api/agent/interview", {
    method: "POST",
    body: JSON.stringify({ messages: messages.slice(-MAX_MESSAGES) }),
  });

/** Generates a plan; with `previous_plan_id` and `feedback` it revises that plan instead. */
export const agentPlan = (messages: AgentMessage[], previous_plan_id?: string, feedback?: string) =>
  apiFetch<{ plan_id: string; plan: AgentPlan }>("/api/agent/plan", {
    method: "POST",
    body: JSON.stringify({ messages: messages.slice(-MAX_MESSAGES), previous_plan_id, feedback }),
  });

export const agentApply = (planId: string) =>
  apiFetch<AppliedPlan>(`/api/agent/plan/${planId}/apply`, { method: "POST" });
