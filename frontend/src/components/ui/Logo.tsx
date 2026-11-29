import { BRAND_NAME } from "../../lib/brand";

/** The Folio seal: a folded folio inside two rings. Drawn in `currentColor`, tinted by `.logo-mark` (brand blue). */
export function LogoMark({ className = "logo-mark" }: { className?: string }) {
  return (
    <svg className={className} viewBox="288 349 304 324" aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeLinejoin="miter">
        <circle cx="440" cy="511" r="145" strokeWidth="11" />
        <circle cx="440" cy="511" r="123" strokeWidth="7" />
        <path d="M385 429H476L513 466V520H385ZM385 477H476L513 466M476 429V477M385 520V595H440V568H385" strokeWidth="10" />
      </g>
    </svg>
  );
}

/** Seal plus the name; the size follows the surrounding font size. `markOnly` for collapsed or tight spaces. */
export function Logo({ markOnly = false }: { markOnly?: boolean }) {
  return (
    <span className="logo">
      <LogoMark />
      {markOnly ? <span className="visually-hidden">{BRAND_NAME}</span> : <span className="logo-name">{BRAND_NAME}</span>}
    </span>
  );
}
