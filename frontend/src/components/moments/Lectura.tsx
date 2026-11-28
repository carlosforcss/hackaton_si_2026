import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { t } from "../../i18n";
import { createTimeline } from "../../lib/timeline";
import type { Region } from "../../lib/regions";
import { DocumentThumb } from "../domain/DocumentThumb";

export type LecturaField = {
  key: string;
  label: string;
  value: string;
  /** 0..1 */
  confidence: number;
  region?: Region;
};

type Props = {
  fields: LecturaField[];
  /** Changing it replays the reading; it also plays once on mount. */
  play: number;
  /** Regions by field key, used when a field has no `region` of its own. */
  regions?: Record<string, Region>;
  /** Name of the source document, used in the "Fuente" line. */
  title?: string;
};

type Phase = { box: boolean; line: boolean; chars: number; confidence: boolean };
type Segment = { x1: number; y1: number; x2: number; y2: number };

const BOX_TO_LINE_MS = 30;
const LINE_MS = 240;
const FIELD_GAP_MS = 150;
const CHAR_MS = 25;
const FADE_AFTER_MS = 2000;

const initial = (fields: LecturaField[]): Phase[] => fields.map(() => ({ box: false, line: false, chars: 0, confidence: false }));
const complete = (fields: LecturaField[]): Phase[] =>
  fields.map((f) => ({ box: true, line: true, chars: f.value.length, confidence: true }));

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * "It reads the document in front of you": each value is boxed on the page, a leader line draws to its field,
 * the value types in, then the confidence appears. Lines fade after 2 s; the source line stays.
 */
export function Lectura({ fields, play, regions, title }: Props) {
  const reduced = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const boxEls = useRef(new Map<string, SVGRectElement>());
  const inputEls = useRef(new Map<string, HTMLInputElement>());
  const [phases, setPhases] = useState<Phase[]>(() => (reduced ? complete(fields) : initial(fields)));
  const [fading, setFading] = useState(Boolean(reduced));
  const [segments, setSegments] = useState<Record<string, Segment>>({});
  const [tick, setTick] = useState(0);

  const regionMap = useMemo(() => {
    const map: Record<string, Region> = { ...regions };
    for (const f of fields) if (f.region) map[f.key] = f.region;
    return map;
  }, [fields, regions]);

  useEffect(() => {
    if (reduced) {
      setPhases(complete(fields));
      setFading(true);
      return;
    }
    const tl = createTimeline();
    setPhases(initial(fields));
    setFading(false);
    const patch = (i: number, change: Partial<Phase>) =>
      setPhases((current) => current.map((p, index) => (index === i ? { ...p, ...change } : p)));
    void (async () => {
      for (let i = 0; i < fields.length; i++) {
        if (i > 0) await tl.step(FIELD_GAP_MS);
        patch(i, { box: true });
        await tl.step(BOX_TO_LINE_MS);
        patch(i, { line: true });
        await tl.step(LINE_MS);
        for (let c = 1; c <= fields[i].value.length; c++) {
          patch(i, { chars: c });
          await tl.step(CHAR_MS);
        }
        patch(i, { confidence: true });
      }
      await tl.step(FADE_AFTER_MS);
      setFading(true);
    })();
    return () => tl.cancel();
    // `fields` identity is intentionally not a trigger: only `play` replays.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [play, reduced]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setTick((n) => n + 1));
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  useIsoLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const origin = root.getBoundingClientRect();
    const next: Record<string, Segment> = {};
    fields.forEach((f, i) => {
      if (!phases[i]?.box) return;
      const box = boxEls.current.get(f.key);
      const input = inputEls.current.get(f.key);
      if (!box || !input) return;
      const a = box.getBoundingClientRect();
      const b = input.getBoundingClientRect();
      next[f.key] = {
        x1: a.right - origin.left,
        y1: a.top + a.height / 2 - origin.top,
        x2: b.left - origin.left,
        y2: b.top + b.height / 2 - origin.top,
      };
    });
    setSegments((current) => {
      const keys = Object.keys(next);
      const same =
        keys.length === Object.keys(current).length &&
        keys.every((k) => current[k] && Object.keys(next[k]).every((p) => Math.abs(current[k][p as keyof Segment] - next[k][p as keyof Segment]) < 0.5));
      return same ? current : next;
    });
  }, [fields, phases, tick]);

  const setBoxRef = useCallback((key: string, el: SVGRectElement | null) => {
    if (el) boxEls.current.set(key, el);
    else boxEls.current.delete(key);
  }, []);

  const highlighted = fields.filter((_, i) => phases[i]?.box).map((f) => f.key);
  const activeIndex = phases.findIndex((p) => p.box && !p.confidence);
  const done = phases.length > 0 && phases.every((p) => p.confidence);

  return (
    <div className="lectura" ref={rootRef}>
      <div className="lectura__page">
        <DocumentThumb
          label={title ?? t("moments.lectura.thumb")}
          regions={regionMap}
          highlight={highlighted}
          activeKey={activeIndex >= 0 ? fields[activeIndex].key : undefined}
          onBoxRef={setBoxRef}
        />
      </div>

      <div className="lectura__panel">
        <h3 className="t-h3">{t("moments.lectura.data")}</h3>
        {fields.map((f, i) => {
          const phase = phases[i] ?? { box: false, line: false, chars: 0, confidence: false };
          const percent = Math.round(f.confidence * 100);
          return (
            <div className="lectura__field" key={f.key}>
              <label className="field-label" htmlFor={`lectura-${play}-${f.key}`}>
                {f.label}
              </label>
              <input
                id={`lectura-${play}-${f.key}`}
                className="control lectura__input"
                readOnly
                value={f.value.slice(0, phase.chars)}
                ref={(el) => {
                  if (el) inputEls.current.set(f.key, el);
                  else inputEls.current.delete(f.key);
                }}
              />
              <span className="lectura__source t-micro ink-3" data-visible={phase.confidence ? "true" : "false"}>
                {title ? t("moments.lectura.source", { document: title, n: percent }) : t("moments.lectura.sourceBare", { n: percent })}
              </span>
            </div>
          );
        })}
        <span className="visually-hidden" aria-live="polite">
          {done ? t("moments.lectura.done", { n: fields.length }) : ""}
        </span>
      </div>

      <svg className="lectura__lines" aria-hidden="true" focusable="false">
        {fields.map((f, i) => {
          const s = segments[f.key];
          if (!s || !phases[i]?.box) return null;
          const mid = s.x1 + (s.x2 - s.x1) / 2;
          return (
            <path
              key={f.key}
              className="lectura__line"
              data-drawn={phases[i].line ? "true" : "false"}
              data-fading={fading ? "true" : "false"}
              pathLength={1}
              d={`M ${s.x1} ${s.y1} H ${mid} V ${s.y2} H ${s.x2}`}
            />
          );
        })}
      </svg>
    </div>
  );
}
