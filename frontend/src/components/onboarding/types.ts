import type { InviteRole, OnboardingStep } from "../../mocks/onboarding";
import type { OrgProfile } from "../../mocks/orgProfile";

export type InviteRow = { id: number; email: string; role: InviteRole };

/** Unsaved form values the previews show while the user types (persistence is debounced). */
export type Drafts = { org: Partial<OrgProfile>; rows: InviteRow[] | null };

export type StepProps = {
  userId: number;
  userEmail: string;
  entityName: string;
  go: (step: OnboardingStep) => void;
  setDrafts: (patch: Partial<Drafts>) => void;
};
