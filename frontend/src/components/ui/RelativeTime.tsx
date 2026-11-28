import { useEffect, useState } from "react";
import { formatRelative } from "../../lib/format";
import { Tooltip } from "./Tooltip";

/** "hace 3 min", refreshed every 30 s, with the absolute time in a tooltip. */
export function RelativeTime({ value }: { value: string | number | Date | null | undefined }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  if (!value) return <span className="ink-3">—</span>;
  const { text, title } = formatRelative(value, now);
  return (
    <Tooltip content={title}>
      <time dateTime={new Date(value).toISOString()} className="num">
        {text}
      </time>
    </Tooltip>
  );
}
