import { useEffect, useMemo, useState } from "react";

const TICK_MS = 38;
// Chunks alternate word / whitespace, so four chunks are two words.
const CHUNKS_PER_TICK = 4;

/** Reveals `text` a couple of words at a time. Screen readers get the whole text at once. */
export function Typewriter({ text, animate }: { text: string; animate: boolean }) {
  const chunks = useMemo(() => text.split(/(\s+)/), [text]);
  const [shown, setShown] = useState(animate ? 0 : chunks.length);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!animate || reduce) {
      setShown(chunks.length);
      return;
    }
    setShown(0);
    const id = window.setInterval(() => {
      setShown((current) => {
        if (current >= chunks.length) {
          window.clearInterval(id);
          return current;
        }
        return current + CHUNKS_PER_TICK;
      });
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [text, animate, chunks.length]);

  return (
    <>
      <span className="visually-hidden">{text}</span>
      <span aria-hidden="true">
        {chunks.slice(0, shown).join("")}
        {shown < chunks.length && <span className="agent-caret" />}
      </span>
    </>
  );
}
