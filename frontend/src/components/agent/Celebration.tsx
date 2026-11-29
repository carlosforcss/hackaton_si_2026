const PIECES = 36;

/** A drawn check inside a ring, with a burst of confetti. Deterministic, so it renders the same every time. */
export function Celebration() {
  return (
    <div className="agent-celebration" aria-hidden="true">
      <svg viewBox="0 0 64 64" className="agent-check">
        <circle cx="32" cy="32" r="28" className="agent-check-ring" />
        <path d="M20 33 l9 9 l16 -19" className="agent-check-mark" />
      </svg>
      {Array.from({ length: PIECES }, (_, index) => {
        const angle = (index / PIECES) * Math.PI * 2;
        const distance = 90 + ((index * 37) % 70);
        return (
          <span
            key={index}
            className="agent-confetti"
            data-tone={index % 4}
            style={
              {
                "--dx": `${Math.round(Math.cos(angle) * distance)}px`,
                "--dy": `${Math.round(Math.sin(angle) * distance - 30)}px`,
                "--rot": `${(index * 53) % 360}deg`,
                "--delay": `${(index % 6) * 30}ms`,
              } as React.CSSProperties
            }
          />
        );
      })}
    </div>
  );
}
