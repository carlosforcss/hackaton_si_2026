import { useEffect, useState } from "react";
import { t, tEnum } from "../../i18n";
import { Block, Section } from "./Specimen";

const COLOR_GROUPS: { group: string; tokens: string[] }[] = [
  { group: "surfaces", tokens: ["canvas", "surface", "surface-sunken", "line", "line-strong"] },
  { group: "text", tokens: ["ink", "ink-2", "ink-3"] },
  { group: "brand", tokens: ["brand", "brand-strong", "brand-soft", "on-brand"] },
  { group: "status", tokens: ["success", "success-soft", "warning", "warning-soft", "danger", "danger-soft"] },
];

/** Bumps whenever `<html data-theme>` changes, so computed token values are read again. */
function useThemeVersion(): number {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const observer = new MutationObserver(() => setVersion((current) => current + 1));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);
  return version;
}

function useTokenValues(tokens: string[]): Record<string, string> {
  const version = useThemeVersion();
  const [values, setValues] = useState<Record<string, string>>({});
  useEffect(() => {
    const style = getComputedStyle(document.documentElement);
    setValues(Object.fromEntries(tokens.map((token) => [token, style.getPropertyValue(`--${token}`).trim()])));
    // `tokens` is a module constant.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);
  return values;
}

const ALL_COLOR_TOKENS = COLOR_GROUPS.flatMap((group) => group.tokens);

export function ColorsSection() {
  const values = useTokenValues(ALL_COLOR_TOKENS);
  return (
    <Section id="colors">
      {COLOR_GROUPS.map(({ group, tokens }) => (
        <Block key={group} title={tEnum("system.colorGroup", group)}>
          <ul className="sys-swatches">
            {tokens.map((token) => (
              <li key={token} className="sys-swatch">
                <span className="sys-swatch-chip" style={{ background: `var(--${token})` }} aria-hidden="true" />
                <div className="stack-2">
                  <p className="mono t-small">{`--${token}`}</p>
                  <p className="mono t-micro ink-3">{values[token] ?? ""}</p>
                  <p className="t-small ink-2">{tEnum("system.color", token)}</p>
                </div>
              </li>
            ))}
          </ul>
        </Block>
      ))}
    </Section>
  );
}

const TYPE_SCALE: { cls: string; spec: string; short?: boolean }[] = [
  { cls: "t-display", spec: "t-display: 56/62, IBM Plex Serif 500", short: true },
  { cls: "t-h1", spec: "t-h1: 32/40, IBM Plex Serif 500", short: true },
  { cls: "t-h2", spec: "t-h2: 22/30, IBM Plex Serif 500" },
  { cls: "t-h3", spec: "t-h3: 16/24, IBM Plex Sans 600" },
  { cls: "t-body-lg", spec: "t-body-lg: 18/30, IBM Plex Sans 400" },
  { cls: "t-body", spec: "t-body: 16/26, IBM Plex Sans 400" },
  { cls: "t-ui", spec: "t-ui: 14/20, IBM Plex Sans 400" },
  { cls: "t-small", spec: "t-small: 13/18, IBM Plex Sans 400" },
  { cls: "t-micro", spec: "t-micro: 12/16, IBM Plex Sans 400" },
];

export function TypeSection() {
  return (
    <Section id="type">
      <Block title={t("system.type.scale")}>
        <div className="sys-card sys-type">
          {TYPE_SCALE.map((row) => (
            <div key={row.cls} className="sys-type-row">
              <p className="mono t-micro ink-3">{row.spec}</p>
              <p className={row.cls}>{t(row.short ? "system.type.sampleShort" : "system.type.sample")}</p>
            </div>
          ))}
        </div>
      </Block>
      <Block title={t("system.type.mono")} note={t("system.type.monoNote")}>
        <div className="sys-card sys-type">
          <div className="sys-type-row">
            <p className="mono t-micro ink-3">{t("system.type.monoSpec")}</p>
            <p className="mono t-ui">CPY-2026-000001</p>
            <p className="mono t-ui">TNO150301AB1</p>
          </div>
          <div className="sys-type-row">
            <p className="mono t-micro ink-3">{t("system.type.numSpec")}</p>
            <p className="t-ui num">$850,000.00 MXN</p>
            <p className="t-ui num">$1,111,111.11 MXN</p>
          </div>
        </div>
      </Block>
    </Section>
  );
}

const SPACING = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
const SPACING_PX = [4, 8, 12, 16, 24, 32, 48, 64, 96];

export function SpacingSection() {
  return (
    <Section id="spacing">
      <div className="sys-card sys-spacing">
        {SPACING.map((step, index) => (
          <div key={step} className="sys-spacing-row">
            <span className="mono t-small">{`--s-${step}`}</span>
            <span className="sys-spacing-bar" style={{ width: `var(--s-${step})` }} aria-hidden="true" />
            <span className="t-small ink-2 num">{t("system.px", { n: SPACING_PX[index] })}</span>
          </div>
        ))}
      </div>
    </Section>
  );
}

const RADII = ["chip", "control", "card", "sheet"] as const;
const RADII_PX = { chip: 3, control: 4, card: 6, sheet: 8 } as const;

export function RadiiSection() {
  return (
    <Section id="radii">
      <ul className="sys-radii">
        {RADII.map((key) => (
          <li key={key} className="sys-radius">
            <span className="sys-radius-box" style={{ borderRadius: `var(--r-${key})` }} aria-hidden="true" />
            <div className="stack-2">
              <p className="mono t-small">{`--r-${key}`}</p>
              <p className="t-small ink-2 num">{t("system.px", { n: RADII_PX[key] })}</p>
              <p className="t-small ink-2">{tEnum("system.radius", key)}</p>
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}

const MOTION: { token: string; ms: number }[] = [
  { token: "--d-fast", ms: 120 },
  { token: "--d-medium", ms: 160 },
  { token: "--d-sheet", ms: 220 },
];

export function ElevationSection() {
  return (
    <Section id="elevation">
      <div className="sys-elevation">
        <div className="sys-elevation-box sys-elevation-flat">
          <p className="mono t-small">{t("system.elevation.flatName")}</p>
          <p className="t-small ink-2">{t("system.elevation.flat")}</p>
        </div>
        <div className="sys-elevation-box sys-elevation-float">
          <p className="mono t-small">--shadow-float</p>
          <p className="t-small ink-2">{t("system.elevation.float")}</p>
        </div>
      </div>
      <Block title={t("system.motion.title")} note={t("system.motion.note")}>
        <ul className="sys-card sys-motion">
          {MOTION.map((item) => (
            <li key={item.token} className="sys-spacing-row">
              <span className="mono t-small">{item.token}</span>
              <span className="t-small ink-2 num">{t("system.ms", { n: item.ms })}</span>
              <span className="t-small ink-2">{tEnum("system.motion", item.token.replace("--d-", ""))}</span>
            </li>
          ))}
          <li className="sys-spacing-row">
            <span className="mono t-small">--ease</span>
            <span className="mono t-small ink-2">cubic-bezier(.2, .8, .2, 1)</span>
            <span className="t-small ink-2">{t("system.motion.ease")}</span>
          </li>
        </ul>
      </Block>
    </Section>
  );
}
