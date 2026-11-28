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
type Preference = "collapsed" | "expanded" | null;

type Props = {
  children: ReactNode;
  /** list = 1200 px max, form = 720 px, full = no limit (flow designer). */
  width?: "list" | "form" | "full";
};

function readPreference(): Preference {
  const stored = localStorage.getItem(SIDEBAR_KEY);
  return stored === "collapsed" || stored === "expanded" ? stored : null;
}

/** Viewport width bucket: narrow < 1024 forces the collapsed rail, medium < 1280 collapses by default. */
function useViewportWidth(): number {
  const [width, setWidth] = useState(1440);
  useEffect(() => {
    const update = () => setWidth(window.innerWidth);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return width;
}

export function AppShell({ children, width = "list" }: Props) {
  const me = useMe();
  const pathname = usePathname();
  const viewport = useViewportWidth();
  const [preference, setPreference] = useState<Preference>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  useEffect(() => setPreference(readPreference()), []);

  useEffect(() => {
    if (me.data === null) {
      window.location.assign(SIGN_IN_PATH);
    }
  }, [me.data]);

  const autoCollapsed = viewport < 1280;
  const collapsed = viewport < 1024 || (preference ? preference === "collapsed" : autoCollapsed);

  function toggleSidebar() {
    const next: Preference = collapsed ? "expanded" : "collapsed";
    localStorage.setItem(SIDEBAR_KEY, next);
    setPreference(next);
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
        <Sidebar pathname={pathname} collapsed={collapsed} canToggle={viewport >= 1024} onToggle={toggleSidebar} />
        <div className="shell-body">
          <TopBar user={me.data} onSearch={api.openPalette} />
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
