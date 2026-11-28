import { z } from "zod";
import { createStore, useStore, type Store } from "./store";

const holidaySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  name: z.string(),
});

export type OrgHoliday = z.infer<typeof holidaySchema>;

const EMPTY: OrgHoliday[] = [];

/** Organization-specific non-working days (added to the federal holidays). Not stored on the server yet. */
export const holidaysStore: Store<OrgHoliday[]> = createStore("holidays", 1, z.array(holidaySchema), EMPTY);

export function addHoliday(holiday: OrgHoliday): void {
  holidaysStore.set((current) =>
    [...current.filter((h) => h.date !== holiday.date), holiday].sort((a, b) => a.date.localeCompare(b.date)),
  );
}

export function removeHoliday(date: string): void {
  holidaysStore.set((current) => current.filter((h) => h.date !== date));
}

export function useOrgHolidays(): OrgHoliday[] {
  return useStore(holidaysStore, EMPTY);
}
