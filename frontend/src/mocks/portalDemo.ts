import { seedCase, seedParty } from "./seed";

/** Fixture for the participant portal when the link is a mock invitation or the embedded landing demo. Sessions are not built yet. */
export const PORTAL_DEMO = {
  organization: "Financiera del Norte",
  request: seedCase.title,
  contactName: seedParty.contacts[0]?.full_name ?? null,
} as const;
