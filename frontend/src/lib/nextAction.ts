import type { CaseDetail, CaseStatus, CaseStep, StepStatus } from "./cases";

export type NextAction =
  /** `waiting` = nothing is actionable yet; `step` is the first blocked one. */
  | { kind: "step"; step: CaseStep; waiting: boolean }
  | { kind: "closed"; status: Extract<CaseStatus, "completed" | "cancelled" | "rejected">; at: string | null }
  | { kind: "none" };

/** Statuses a person can act on now, most urgent first (a review waits on someone, so it beats a ready step). */
const ACTIONABLE: StepStatus[] = ["in_review", "changes_requested", "in_progress", "ready"];

/** What happens next in a case: the most urgent actionable step, else the first blocked one, else the closing state. */
export function nextAction(detail: Pick<CaseDetail, "status" | "steps">, closedAt: string | null = null): NextAction {
  if (detail.status === "completed" || detail.status === "cancelled" || detail.status === "rejected") {
    return { kind: "closed", status: detail.status, at: closedAt };
  }
  for (const status of ACTIONABLE) {
    const step = detail.steps.find((candidate) => candidate.status === status);
    if (step) return { kind: "step", step, waiting: false };
  }
  const blocked = detail.steps.find((candidate) => candidate.status === "blocked");
  return blocked ? { kind: "step", step: blocked, waiting: true } : { kind: "none" };
}
