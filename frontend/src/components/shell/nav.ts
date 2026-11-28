import { Building2, FileText, FolderOpen, Inbox, Settings, Sparkles, Users, Workflow, type LucideIcon } from "lucide-react";
import type { MessageKey } from "../../i18n";

export type NavItem = { href: string; label: MessageKey; icon: LucideIcon };

export const MAIN_NAV: NavItem[] = [
  { href: "/inicio", label: "shell.nav.home", icon: Sparkles },
  { href: "/pendientes", label: "shell.nav.pending", icon: Inbox },
  { href: "/expedientes", label: "shell.nav.cases", icon: FolderOpen },
  { href: "/flujos", label: "shell.nav.flows", icon: Workflow },
  { href: "/partes", label: "shell.nav.parties", icon: Building2 },
  { href: "/documentos", label: "shell.nav.documents", icon: FileText },
  { href: "/equipo", label: "shell.nav.team", icon: Users },
];

export const SETTINGS_NAV: NavItem = { href: "/ajustes", label: "shell.nav.settings", icon: Settings };

/** Event the palette dispatches for "Invitar participante"; the case page listens and opens its invite sheet. */
export const INVITE_EVENT = "folio:invite";

/** Where signed-out visitors are sent. Becomes `/entrar` when the auth screens land. */
export const SIGN_IN_PATH = "/entrar";

export function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
