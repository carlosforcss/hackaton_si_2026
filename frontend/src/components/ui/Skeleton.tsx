type Props = { width?: number | string; height?: number | string; rows?: number };

/** Placeholder with fixed dimensions so the final layout does not shift. */
export function Skeleton({ width = "100%", height = 16, rows = 1 }: Props) {
  return (
    <div className="skeleton-stack" aria-hidden="true">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="skeleton" style={{ width, height }} />
      ))}
    </div>
  );
}
