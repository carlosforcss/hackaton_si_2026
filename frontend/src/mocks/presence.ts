/**
 * Mock presence between browser tabs (BroadcastChannel). Stands in for the SSE channel plus Redis presence key
 * that the real feature will use: entries expire after 30 s without a heartbeat.
 */

export type PresenceSection = "steps" | "documents" | "data" | "log";

export type PresenceEntry = {
  /** Unique per tab. */
  tabId: string;
  caseId: string;
  name: string;
  section: PresenceSection;
  at: number;
};

type Message =
  | { type: "beat"; entry: PresenceEntry }
  | { type: "leave"; tabId: string; caseId: string }
  | { type: "hello" };

export const PRESENCE_CHANNEL = "folio-presence";
export const PRESENCE_TTL_MS = 30_000;
export const HEARTBEAT_MS = 10_000;

/** Simulated reviewer shown by `<Presencia simulate>` when no other tab is present. Fixture data. */
export const SIMULATED_ENTRY: Omit<PresenceEntry, "caseId" | "at"> = {
  tabId: "simulated-luis",
  name: "Luis Analista",
  section: "documents",
};

const tabId = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()).slice(2);

let channel: BroadcastChannel | null | undefined;
const remote = new Map<string, PresenceEntry>(); // key: `${caseId}:${tabId}`
const own = new Map<string, PresenceEntry>(); // caseId → entry published by this tab
const listeners = new Set<() => void>();

function getChannel(): BroadcastChannel | null {
  if (channel !== undefined) return channel;
  if (typeof BroadcastChannel === "undefined") return (channel = null);
  channel = new BroadcastChannel(PRESENCE_CHANNEL);
  channel.onmessage = (event: MessageEvent<Message>) => {
    const message = event.data;
    if (message.type === "beat") {
      remote.set(`${message.entry.caseId}:${message.entry.tabId}`, message.entry);
    } else if (message.type === "leave") {
      remote.delete(`${message.caseId}:${message.tabId}`);
    } else {
      // A tab just opened: answer right away so it sees us without waiting for the next heartbeat.
      own.forEach((entry) => channel?.postMessage({ type: "beat", entry: { ...entry, at: Date.now() } } satisfies Message));
      return;
    }
    listeners.forEach((listener) => listener());
  };
  return channel;
}

/** Announces (or refreshes) this tab as viewing `caseId`. Call every `HEARTBEAT_MS` while the page is open. */
export function publishPresence(caseId: string, info: { name: string; section: PresenceSection }): void {
  const entry: PresenceEntry = { tabId, caseId, name: info.name, section: info.section, at: Date.now() };
  own.set(caseId, entry);
  getChannel()?.postMessage({ type: "beat", entry } satisfies Message);
}

export function leavePresence(caseId: string): void {
  own.delete(caseId);
  getChannel()?.postMessage({ type: "leave", tabId, caseId } satisfies Message);
}

function current(caseId: string, now: number): PresenceEntry[] {
  const out: PresenceEntry[] = [];
  for (const [key, entry] of remote) {
    if (now - entry.at > PRESENCE_TTL_MS) remote.delete(key);
    else if (entry.caseId === caseId) out.push(entry);
  }
  return out.sort((a, b) => b.at - a.at);
}

/** Calls `listener` with the other tabs viewing `caseId` now and whenever that set changes or an entry expires. */
export function subscribePresence(caseId: string, listener: (entries: PresenceEntry[]) => void): () => void {
  const notify = () => listener(current(caseId, Date.now()));
  listeners.add(notify);
  const bus = getChannel();
  bus?.postMessage({ type: "hello" } satisfies Message);
  const sweep = setInterval(notify, 5_000);
  notify();
  return () => {
    listeners.delete(notify);
    clearInterval(sweep);
  };
}
