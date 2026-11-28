import { useEffect, useId, useRef, useState } from "react";
import { t } from "../../i18n";
import { BRAND_NAME } from "../../lib/brand";

type Props = {
  /** Rendered width and height in px. */
  size: number;
  className?: string;
};

/**
 * Notarial seal, decorative. It is stamped once, the first time it scrolls into view: the CSS animation
 * (`.seal[data-state="stamped"]`) is collapsed to an instant by the global reduced-motion rule.
 */
export function Seal({ size, className }: Props) {
  const ringId = `seal-ring-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const ref = useRef<SVGSVGElement>(null);
  const [state, setState] = useState<"armed" | "stamped">("armed");

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      setState("stamped");
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setState("stamped");
          observer.disconnect();
        }
      },
      { threshold: 0.6 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const ring = t("landing.seal.ring");

  return (
    <svg
      ref={ref}
      className={["seal", className].filter(Boolean).join(" ")}
      data-state={state}
      width={size}
      height={size}
      viewBox="0 0 200 200"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <path id={ringId} d="M100 100 m-74 0 a74 74 0 1 1 148 0 a74 74 0 1 1 -148 0" />
      </defs>
      <circle cx="100" cy="100" r="97" className="seal__rule seal__rule--strong" />
      <circle cx="100" cy="100" r="91" className="seal__rule" />
      <circle cx="100" cy="100" r="56" className="seal__rule" />
      <text className="seal__ring">
        <textPath href={`#${ringId}`} textLength="460" lengthAdjust="spacing">
          {`${ring} ${ring}`}
        </textPath>
      </text>
      <text x="100" y="116" textAnchor="middle" className="seal__initial">
        {BRAND_NAME.charAt(0)}
      </text>
      <text x="100" y="138" textAnchor="middle" className="seal__caption">
        {t("landing.seal.center")}
      </text>
    </svg>
  );
}
