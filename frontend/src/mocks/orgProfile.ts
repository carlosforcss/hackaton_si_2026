import { z } from "zod";
import { passesAA } from "../lib/contrast";
import { createStore, useStore, type Store } from "./store";

/**
 * Institutional colors offered to organizations. Hex values are user data (they brand the portal and the constancias),
 * which is why they live here and not in tokens.css. Each one must carry white text at WCAG AA.
 */
export const ORG_COLOR_PRESETS = [
  { key: "navy", hex: "#1E3765" },
  { key: "forest", hex: "#1B5E3B" },
  { key: "wine", hex: "#7A1F2E" },
  { key: "slate", hex: "#334155" },
  { key: "teal", hex: "#0F5E66" },
  { key: "plum", hex: "#5B2A6E" },
] as const;

export type OrgColorKey = (typeof ORG_COLOR_PRESETS)[number]["key"];

export const ORG_TEXT_ON_COLOR = "#FFFFFF";
export const DEFAULT_ORG_COLOR: OrgColorKey = "navy";

for (const preset of ORG_COLOR_PRESETS) {
  if (!passesAA(ORG_TEXT_ON_COLOR, preset.hex)) {
    throw new Error(`Organization color preset "${preset.key}" fails 4.5:1 contrast with white text`);
  }
}

const colorKeys = ORG_COLOR_PRESETS.map((preset) => preset.key) as [OrgColorKey, ...OrgColorKey[]];

const schema = z.object({
  legalName: z.string(),
  tradeName: z.string(),
  rfc: z.string(),
  slug: z.string(),
  /** True once the user edited the slug by hand, so it stops following the name. */
  slugEdited: z.boolean(),
  /** Data URL of the uploaded logo (png, jpg or svg, at most 512 KB). */
  logo: z.string().nullable(),
  color: z.enum(colorKeys),
});

export type OrgProfile = z.infer<typeof schema>;

export const EMPTY_ORG_PROFILE: OrgProfile = {
  legalName: "",
  tradeName: "",
  rfc: "",
  slug: "",
  slugEdited: false,
  logo: null,
  color: DEFAULT_ORG_COLOR,
};

/** Organization branding and legal data. Not stored on the server yet (the portal and constancias read it from here). */
export const orgProfileStore: Store<OrgProfile> = createStore("orgProfile", 1, schema, EMPTY_ORG_PROFILE);

export function useOrgProfile(): OrgProfile {
  return useStore(orgProfileStore, EMPTY_ORG_PROFILE);
}

export function updateOrgProfile(patch: Partial<OrgProfile>): void {
  orgProfileStore.set((current) => ({ ...current, ...patch }));
}

export function orgColorHex(color: OrgColorKey): string {
  return (ORG_COLOR_PRESETS.find((preset) => preset.key === color) ?? ORG_COLOR_PRESETS[0]).hex;
}

/** Kebab-case slug from a display name: accents stripped, `[a-z0-9-]` only. */
export function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

/** Fixture shown in the onboarding preview of an acuse de recibo header. */
export const ORG_PREVIEW_SAMPLE = { folio: "CPY-2026-000042", issuedAt: "2026-11-28T14:32:00-06:00" } as const;
