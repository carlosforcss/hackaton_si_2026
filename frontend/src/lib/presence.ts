import { useEffect, useRef } from "react";
import { HEARTBEAT_MS, leavePresence, publishPresence, type PresenceSection } from "../mocks/presence";
import { useMe } from "./useMe";

/** Heartbeat for the signed-in user while a case page is open; leaves on unmount. */
export function usePresenceHeartbeat(caseId: string | undefined, section: PresenceSection): void {
  const { data: me } = useMe();
  const name = me?.full_name || me?.email;
  const sectionRef = useRef(section);
  sectionRef.current = section;

  useEffect(() => {
    if (!caseId || !name) return;
    const beat = () => publishPresence(caseId, { name, section: sectionRef.current });
    beat();
    const id = setInterval(beat, HEARTBEAT_MS);
    return () => {
      clearInterval(id);
      leavePresence(caseId);
    };
  }, [caseId, name]);

  // Section changes refresh immediately instead of waiting for the next beat.
  useEffect(() => {
    if (caseId && name) publishPresence(caseId, { name, section });
  }, [caseId, name, section]);
}
