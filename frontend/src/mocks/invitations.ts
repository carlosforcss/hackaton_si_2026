import { z } from "zod";
import { createStore, useStore, type Store } from "./store";

const invitationSchema = z.object({
  id: z.string(),
  /** `team` invites a person into the organization; `participant` gives an external person a portal link. */
  kind: z.enum(["team", "participant"]),
  /** Capability token of the portal link `/p/<token>`. */
  token: z.string(),
  name: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  channel: z.enum(["email", "whatsapp"]),
  /** Role chosen for team invitations (`is_admin`, `gestor`, `analista`, `comite_credito`, `lectura`). */
  role: z.string().nullable(),
  /** What the invitation is about (case folio, party name); free text for display. */
  context: z.string().nullable(),
  createdAt: z.string(),
  sentAt: z.string(),
});

export type Invitation = z.infer<typeof invitationSchema>;
export type NewInvitation = Pick<Invitation, "kind" | "channel"> &
  Partial<Pick<Invitation, "name" | "email" | "phone" | "role" | "context">>;

const EMPTY: Invitation[] = [];

/** Invitations are not built on the server yet: they live in this browser only. */
export const invitationsStore: Store<Invitation[]> = createStore("invitations", 1, z.array(invitationSchema), EMPTY);

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function addInvitation(input: NewInvitation): Invitation {
  const now = new Date().toISOString();
  const invitation: Invitation = {
    id: crypto.randomUUID(),
    token: randomToken(),
    name: input.name ?? null,
    email: input.email ?? null,
    phone: input.phone ?? null,
    role: input.role ?? null,
    context: input.context ?? null,
    kind: input.kind,
    channel: input.channel,
    createdAt: now,
    sentAt: now,
  };
  invitationsStore.set((current) => [invitation, ...current]);
  return invitation;
}

export function resendInvitation(id: string): void {
  const sentAt = new Date().toISOString();
  invitationsStore.set((current) => current.map((item) => (item.id === id ? { ...item, sentAt } : item)));
}

export function revokeInvitation(id: string): void {
  invitationsStore.set((current) => current.filter((item) => item.id !== id));
}

export function useInvitations(): Invitation[] {
  return useStore(invitationsStore, EMPTY);
}

/** Portal link for an invitation token. */
export function inviteLink(token: string): string {
  return `${window.location.origin}/p/${token}`;
}
