import { useEffect, useState } from "react";
import { t, tEnum } from "../../i18n";
import { getDensity, getTheme, setDensity, setTheme, type Density, type Theme } from "../../lib/theme";
import { loadSeedEvents } from "../../mocks/seed";
import { Providers } from "../Providers";
import { SegmentedControl } from "../ui";
import { ButtonsSection, FeedbackSection, FieldsSection, IdentifiersSection, NavigationSection, OverlaysSection, StatusSection, TableSection } from "./Controls";
import { ConflictSection, ConstanciaSection, DocumentsSection, FichaSection, StepsSection, type Anchor } from "./DomainSections";
import { ColorsSection, ElevationSection, RadiiSection, SpacingSection, TypeSection } from "./Foundations";
import { MomentsSection } from "./MomentSections";

const SECTIONS = [
  "colors", "type", "spacing", "radii", "elevation",
  "buttons", "fields", "status", "identifiers", "table", "navigation", "overlays", "feedback",
  "ficha", "steps", "documents", "conflict", "constancia", "moments",
] as const;

const THEMES: Theme[] = ["light", "dark", "system"];
const DENSITIES: Density[] = ["comfortable", "compact"];

function Page() {
  const [theme, setThemeState] = useState<Theme>(() => getTheme());
  const [density, setDensityState] = useState<Density>(() => getDensity());
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const [origin, setOrigin] = useState("");

  // `system` follows the OS while the page is open.
  useEffect(() => {
    if (theme !== "system") return;
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => setTheme("system");
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, [theme]);

  useEffect(() => {
    setOrigin(window.location.origin);
    let live = true;
    void loadSeedEvents().then((events) => {
      const last = events[events.length - 1];
      if (live && last?.hash) setAnchor({ hash: last.hash, at: last.occurred_at });
    });
    return () => {
      live = false;
    };
  }, []);

  return (
    <div className="sys-page">
      <a className="skip-link" href="#contenido">
        {t("system.skip")}
      </a>
      <header className="sys-header">
        <div className="sys-header-title">
          <span className="sys-wordmark">{t("app.name")}</span>
          <h1 className="t-h2">{t("system.title")}</h1>
        </div>
        <div className="sys-header-controls">
          <SegmentedControl
            label={t("system.theme.label")}
            value={theme}
            onValueChange={(next) => {
              setTheme(next);
              setThemeState(next);
            }}
            options={THEMES.map((value) => ({ value, label: tEnum("system.theme", value) }))}
          />
          <SegmentedControl
            label={t("system.density.label")}
            value={density}
            onValueChange={(next) => {
              setDensity(next);
              setDensityState(next);
            }}
            options={DENSITIES.map((value) => ({ value, label: tEnum("system.density", value) }))}
          />
        </div>
      </header>
      <div className="sys-layout">
        <nav className="sys-toc" aria-label={t("system.toc")}>
          <ul>
            {SECTIONS.map((id) => (
              <li key={id}>
                <a href={`#${id}`} className="t-small">
                  {tEnum("system.section", id)}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <main id="contenido" className="sys-main">
          <p className="t-body-lg ink-2 sys-lead">{t("system.lead")}</p>
          <ColorsSection />
          <TypeSection />
          <SpacingSection />
          <RadiiSection />
          <ElevationSection />
          <ButtonsSection />
          <FieldsSection />
          <StatusSection />
          <IdentifiersSection />
          <TableSection />
          <NavigationSection />
          <OverlaysSection />
          <FeedbackSection />
          <FichaSection />
          <StepsSection />
          <DocumentsSection />
          <ConflictSection />
          <ConstanciaSection anchor={anchor} origin={origin} />
          <MomentsSection anchor={anchor} origin={origin} />
        </main>
      </div>
    </div>
  );
}

/** Public style guide: tokens, type, every component with its states, the ficha, the constancia and the six moments. */
export default function SystemPage() {
  return (
    <Providers>
      <Page />
    </Providers>
  );
}
