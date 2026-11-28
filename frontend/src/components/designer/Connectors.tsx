import { useCallback, useEffect, useLayoutEffect, useState, type RefObject } from "react";
import type { FlowStep } from "../../lib/definition";

type Point = [number, number];
type Box = { l: number; r: number; cy: number };
type Edge = { id: string; d: string; arrow: string; kind: "in" | "out" | "all" };

const ELBOW = 4;
const GUTTER = 12;

/** Polyline with rounded elbows (quadratic corners of radius `ELBOW`). */
function roundedPath(raw: Point[]): string {
  const points = raw.filter((point, index) => index === 0 || point[0] !== raw[index - 1][0] || point[1] !== raw[index - 1][1]);
  let d = `M${points[0][0]} ${points[0][1]}`;
  for (let i = 1; i < points.length; i++) {
    const [cx, cy] = points[i];
    const next = points[i + 1];
    if (!next) {
      d += ` L${cx} ${cy}`;
      continue;
    }
    const [px, py] = points[i - 1];
    const radius = Math.min(ELBOW, Math.hypot(cx - px, cy - py) / 2, Math.hypot(next[0] - cx, next[1] - cy) / 2);
    const inLen = Math.hypot(cx - px, cy - py) || 1;
    const outLen = Math.hypot(next[0] - cx, next[1] - cy) || 1;
    const sx = cx - ((cx - px) / inLen) * radius;
    const sy = cy - ((cy - py) / inLen) * radius;
    const ex = cx + ((next[0] - cx) / outLen) * radius;
    const ey = cy + ((next[1] - cy) / outLen) * radius;
    d += ` L${sx} ${sy} Q${cx} ${cy} ${ex} ${ey}`;
  }
  return d;
}

/** Orthogonal route from the right edge of `from` to the left edge of `to` (around the left gutter when `to` is not to the right). */
function route(from: Box, to: Box): { d: string; arrow: string } {
  const points: Point[] =
    from.r + 8 <= to.l
      ? [
          [from.r, from.cy],
          [from.r + (to.l - from.r) / 2, from.cy],
          [from.r + (to.l - from.r) / 2, to.cy],
          [to.l, to.cy],
        ]
      : [
          [from.l, from.cy],
          [Math.min(from.l, to.l) - GUTTER, from.cy],
          [Math.min(from.l, to.l) - GUTTER, to.cy],
          [to.l, to.cy],
        ];
  return { d: roundedPath(points), arrow: `M${to.l} ${to.cy} l-6 -3.5 v7 z` };
}

type Props = {
  containerRef: RefObject<HTMLElement | null>;
  steps: FlowStep[];
  /** Hovered or selected step: its inputs and outputs are drawn. */
  activeKey: string | null;
  showAll: boolean;
  /** Changes whenever cards may have moved. */
  layoutKey: string;
};

/** SVG overlay over the canvas: dependencies as orthogonal paths (inputs in gray, outputs in navy). */
export function Connectors({ containerRef, steps, activeKey, showAll, layoutKey }: Props) {
  const [edges, setEdges] = useState<Edge[]>([]);
  const [size, setSize] = useState({ width: 0, height: 0 });

  const compute = useCallback(() => {
    const root = containerRef.current;
    if (!root) return;
    const origin = root.getBoundingClientRect();
    const boxes = new Map<string, Box>();
    for (const element of root.querySelectorAll<HTMLElement>("[data-step-key]")) {
      const rect = element.getBoundingClientRect();
      boxes.set(element.dataset.stepKey ?? "", {
        l: rect.left - origin.left,
        r: rect.right - origin.left,
        cy: rect.top - origin.top + rect.height / 2,
      });
    }
    const wanted: { from: string; to: string; kind: Edge["kind"] }[] = [];
    for (const step of steps) {
      for (const dependency of step.depends_on ?? []) {
        if (showAll) wanted.push({ from: dependency, to: step.key, kind: "all" });
        else if (step.key === activeKey) wanted.push({ from: dependency, to: step.key, kind: "in" });
        else if (dependency === activeKey) wanted.push({ from: dependency, to: step.key, kind: "out" });
      }
    }
    setEdges(
      wanted.flatMap(({ from, to, kind }) => {
        const a = boxes.get(from);
        const b = boxes.get(to);
        return a && b && from !== to ? [{ id: `${from}>${to}`, kind, ...route(a, b) }] : [];
      }),
    );
    setSize({ width: root.scrollWidth, height: root.scrollHeight });
  }, [containerRef, steps, activeKey, showAll]);

  useLayoutEffect(compute, [compute, layoutKey]);

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    const observer = new ResizeObserver(compute);
    observer.observe(root);
    for (const column of root.querySelectorAll(".designer-column")) observer.observe(column);
    window.addEventListener("resize", compute);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", compute);
    };
  }, [containerRef, compute, layoutKey]);

  return (
    <svg className="designer-connectors" width={size.width} height={size.height} aria-hidden="true" focusable="false">
      {edges.map((edge) => (
        <g key={`${edge.kind}-${edge.id}`} className={`connector connector-${edge.kind}`}>
          <path d={edge.d} fill="none" />
          <path d={edge.arrow} stroke="none" />
        </g>
      ))}
    </svg>
  );
}
