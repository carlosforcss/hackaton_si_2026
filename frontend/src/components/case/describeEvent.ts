import { t, tEnum } from "../../i18n";
import type { CaseDetail, CaseEvent } from "../../lib/cases";

function subjectOf(event: CaseEvent, detail: CaseDetail): string {
  const payload = event.payload;
  const requirement = typeof payload.requirement === "string" ? payload.requirement : null;
  if (requirement) return detail.documents.find((d) => d.key === requirement)?.label ?? requirement;
  const stepKey = typeof payload.step === "string" ? payload.step : event.step_key;
  if (stepKey) return detail.steps.find((s) => s.key === stepKey)?.name ?? stepKey;
  const fieldKey = typeof payload.field === "string" ? payload.field : null;
  if (fieldKey) return detail.fields.find((f) => f.key === fieldKey)?.label ?? fieldKey;
  return "";
}

export function describeEvent(event: CaseEvent, detail: CaseDetail): string {
  return tEnum("event", event.event_type, { subject: subjectOf(event, detail) });
}

export function actorName(event: CaseEvent): string {
  if (event.actor_name) return event.actor_name;
  return t(event.actor_type === "participant" ? "event.actor.participant" : "event.actor.system");
}
