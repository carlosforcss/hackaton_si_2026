import { useEffect, useMemo, useState, type ReactNode } from "react";
import { t } from "../../i18n";
import { useHotkeys } from "../../lib/useHotkeys";
import { useMe } from "../../lib/useMe";
import { CommandPalette } from "./CommandPalette";
import { MobileTabBar } from "./MobileTabBar";
import { SIGN_IN_PATH } from "./nav";
import { ShellContext } from "./ShellContext";
import { ShortcutsDialog } from "./ShortcutsDialog";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";
import { usePathname } from "./usePathname";

const SIDEBAR_KEY = "folio.sidebar";

type Props = {
  children: ReactNode;
  /** list = 1200 px max, form = 720 px, full = no limit (flow designer). */
  width?: "list" | "form" | "full";
};

export function AppShell({ children, width = "list" }: Props) {
  const me = useMe();
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  useEffect(() => setCollapsed(localStorage.getItem(SIDEBAR_KEY) === "collapsed"), []);

  useEffect(() => {
    if (me.data === null) {
      window.location.assign(SIGN_IN_PATH);
    }
  }, [me.data]);

  function toggleSidebar() {
    const next = !collapsed;
    localStorage.setItem(SIDEBAR_KEY, next ? "collapsed" : "expanded");
    document.documentElement.dataset.sidebar = next ? "collapsed" : "expanded";
    setCollapsed(next);
  }

  useHotkeys({
    "mod+k": (event) => {
      event.preventDefault();
      setPaletteOpen((open) => !open);
    },
    "?": () => setShortcutsOpen(true),
  });

  const api = useMemo(
    () => ({ openPalette: () => setPaletteOpen(true), openShortcuts: () => setShortcutsOpen(true) }),
    [],
  );

  return (
    <ShellContext.Provider value={api}>
      <div className="shell" data-collapsed={collapsed}>
        <a href="#contenido" className="skip-link">
          {t("shell.skip")}
        </a>
        <Sidebar pathname={pathname} collapsed={collapsed} />
        <div className="shell-body">
          <TopBar user={me.data} onSearch={api.openPalette} collapsed={collapsed} onToggleSidebar={toggleSidebar} />
          <main id="contenido" tabIndex={-1} className="shell-content" data-width={width}>
            {children}
          </main>
        </div>
        <MobileTabBar pathname={pathname} user={me.data} onSearch={api.openPalette} />
      </div>
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
      <ShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
    </ShellContext.Provider>
  );
}
