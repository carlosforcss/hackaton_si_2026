import { t } from "../../i18n";
import type { Region } from "../../lib/regions";

type Props = {
  label?: string;
  regions?: Record<string, Region>;
  /** Region keys to outline; only those present in `regions` are drawn. */
  highlight?: string[];
  activeKey?: string;
  onBoxRef?: (key: string, el: SVGRectElement | null) => void;
  className?: string;
};

// The page is drawn in a 100 x 130 box (letter proportions); regions are 0..1 fractions of it.
const W = 100;
const H = 130;

function seed(text: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

function textLines(label: string) {
  const rand = seed(label);
  const lines: { y: number; width: number }[] = [];
  for (let y = 38; y < H - 10; y += 5) {
    // A blank row now and then reads as a paragraph break.
    if (rand() < 0.12) continue;
    lines.push({ y, width: 40 + Math.round(rand() * 44) });
  }
  return lines;
}

/** SVG facsimile of a document page: grey text lines plus a thin brand box per highlighted region. */
export function DocumentThumb({ label, regions, highlight = [], activeKey, onBoxRef, className }: Props) {
  const name = label ?? t("moments.thumb.default");
  const lines = textLines(name);
  const boxes = highlight.filter((key) => regions?.[key]);
  return (
    <svg className={`doc-thumb${className ? ` ${className}` : ""}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={name}>
      <rect className="doc-thumb__page" x={0.5} y={0.5} width={W - 1} height={H - 1} rx={1.5} />
      <rect className="doc-thumb__line doc-thumb__line--strong" x={8} y={10} width={34} height={3} rx={1} />
      <rect className="doc-thumb__line" x={W - 38} y={10} width={30} height={2} rx={1} />
      <rect className="doc-thumb__line" x={W - 38} y={15} width={22} height={2} rx={1} />
      <rect className="doc-thumb__line doc-thumb__line--strong" x={8} y={26} width={58} height={3.5} rx={1} />
      {lines.map((line) => (
        <rect key={line.y} className="doc-thumb__line" x={8} y={line.y} width={line.width} height={2} rx={1} />
      ))}
      {boxes.map((key) => {
        const r = regions![key];
        return (
          <rect
            key={key}
            ref={(el) => onBoxRef?.(key, el)}
            className="doc-thumb__box"
            data-active={key === activeKey ? "true" : undefined}
            data-key={key}
            x={r.x * W}
            y={r.y * H}
            width={r.w * W}
            height={r.h * H}
            rx={0.8}
          />
        );
      })}
    </svg>
  );
}
