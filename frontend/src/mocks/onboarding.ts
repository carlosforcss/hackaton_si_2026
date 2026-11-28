import { z } from "zod";
import { createStore, useStore, type Store } from "./store";

export const ONBOARDING_STEPS = ["organizacion", "tipos", "equipo", "flujo", "resumen"] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

/** Role values follow `users.roles`; Administrador maps to `is_admin`. */
export const INVITE_ROLES = ["is_admin", "gestor", "analista", "comite_credito", "lectura"] as const;
export type InviteRole = (typeof INVITE_ROLES)[number];

const progressSchema = z.object({
  /** Highest step index the user has reached; later URLs redirect here. */
  reached: z.number().int().min(0).max(ONBOARDING_STEPS.length - 1),
  categories: z.array(z.string()),
  invites: z.array(z.object({ email: z.string(), role: z.enum(INVITE_ROLES) })),
  /** Key of the chosen flow template (`credito_pyme`, `blank`, ...). */
  template: z.string().nullable(),
  /** Id of the flow draft's version row: the designer opens `/flujos/<flowId>`. */
  flowId: z.string().nullable(),
  /** Id of the created (or reused) case type. */
  caseTypeId: z.string().nullable(),
  /** Name of the flow created in this wizard, shown in the summary. */
  flowName: z.string().nullable(),
  done: z.boolean(),
});

export type OnboardingProgress = z.infer<typeof progressSchema>;

export const EMPTY_PROGRESS: OnboardingProgress = {
  reached: 0,
  categories: [],
  invites: [],
  template: null,
  flowId: null,
  caseTypeId: null,
  flowName: null,
  done: false,
};

const EMPTY_ALL: Record<string, OnboardingProgress> = {};

/** Wizard progress per user id (the server has no onboarding state). */
export const onboardingStore: Store<Record<string, OnboardingProgress>> = createStore(
  "onboarding",
  1,
  z.record(z.string(), progressSchema),
  EMPTY_ALL,
);

export function getProgress(userId: number | string): OnboardingProgress {
  return onboardingStore.get()[String(userId)] ?? EMPTY_PROGRESS;
}

export function updateProgress(userId: number | string, patch: Partial<OnboardingProgress>): void {
  onboardingStore.set((all) => ({
    ...all,
    [String(userId)]: { ...(all[String(userId)] ?? EMPTY_PROGRESS), ...patch },
  }));
}

/** Moves `reached` forward only. */
export function reachStep(userId: number | string, index: number): void {
  const current = getProgress(userId);
  if (index > current.reached) updateProgress(userId, { reached: index });
}

export function useProgress(userId: number | string | undefined): OnboardingProgress {
  const all = useStore(onboardingStore, EMPTY_ALL);
  return userId === undefined ? EMPTY_PROGRESS : (all[String(userId)] ?? EMPTY_PROGRESS);
}
