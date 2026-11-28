import { useEffect, useState } from "react";
import { t, tEnum } from "../../i18n";
import { SIMULATED_ENTRY, subscribePresence, type PresenceEntry } from "../../mocks/presence";
import { Avatar } from "../ui/Avatar";

type Props = {
  caseId?: string;
  /** Shows the fixture reviewer "Luis Analista" while no other tab is present. */
  simulate?: boolean;
};

/** Avatars of the other people viewing the expediente, with what the most recent one is doing. */
export function Presencia({ caseId, simulate }: Props) {
  const [entries, setEntries] = useState<PresenceEntry[]>([]);

  useEffect(() => {
    if (!caseId) {
      setEntries([]);
      return;
    }
    return subscribePresence(caseId, setEntries);
  }, [caseId]);

  const shown: PresenceEntry[] =
    entries.length > 0 || !simulate ? entries : [{ ...SIMULATED_ENTRY, caseId: caseId ?? "", at: Date.now() }];

  // One person in two tabs counts once.
  const people: PresenceEntry[] = [];
  for (const entry of shown) if (!people.some((p) => p.name === entry.name)) people.push(entry);

  const [lead, ...others] = people;
  return (
    <div className="presencia" aria-live="polite" aria-label={t("moments.presence.label")} role="group">
      {lead && (
        <>
          <span className="presencia__avatars">
            {people.map((p) => (
              <Avatar key={p.name} name={p.name} size={24} />
            ))}
          </span>
          <span className="t-small ink-2">
            {t("moments.presence.reviewing", { name: lead.name, section: tEnum("moments.presence.section", lead.section) })}
            {others.length > 0 && ` ${t("moments.presence.more", { n: others.length })}`}
          </span>
        </>
      )}
    </div>
  );
}
