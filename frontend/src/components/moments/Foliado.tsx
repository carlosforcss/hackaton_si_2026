import { motion, useReducedMotion } from "motion/react";

type Props = {
  folio: string;
  /** Changing it replays the roll; it also plays once on mount. */
  play: number;
};

const EASE: [number, number, number, number] = [0.3, 1.3, 0.5, 1];
const FADE_S = 0.12;
const DIGIT_S = 0.32;
const STAGGER_S = 0.04;
// Strip: digits 0-9 plus a repeated 0 so the overshoot of a 9 never reveals an empty cell.
const STRIP = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0];

function split(folio: string): { prefix: string; counter: string } {
  const match = /^(.*?)(\d+)$/.exec(folio);
  return match ? { prefix: match[1], counter: match[2] } : { prefix: folio, counter: "" };
}

/** The folio assigned like a mechanical foliadora: prefix and year appear, then each counter digit rolls into place. */
export function Foliado({ folio, play }: Props) {
  const reduced = useReducedMotion();
  const { prefix, counter } = split(folio);

  if (reduced) {
    return (
      <span className="foliado" aria-label={folio} role="img">
        <span aria-hidden="true">{folio}</span>
      </span>
    );
  }

  return (
    <span className="foliado" aria-label={folio} role="img" key={play}>
      <motion.span
        aria-hidden="true"
        className="foliado__prefix"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: FADE_S }}
      >
        {prefix}
      </motion.span>
      {[...counter].map((char, index) => (
        <span className="foliado__cell" aria-hidden="true" key={index}>
          <motion.span
            className="foliado__strip"
            initial={{ y: "0%" }}
            animate={{ y: `${(-Number(char) * 100) / STRIP.length}%` }}
            transition={{ duration: DIGIT_S, ease: EASE, delay: FADE_S + index * STAGGER_S }}
          >
            {STRIP.map((digit, i) => (
              <span className="foliado__digit" key={i}>
                {digit}
              </span>
            ))}
          </motion.span>
        </span>
      ))}
    </span>
  );
}
