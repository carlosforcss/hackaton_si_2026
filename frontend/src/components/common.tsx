import type { ReactNode } from "react";
import { tEnum } from "../i18n";

export type FieldLike = { type: string; label: string; options?: string[] | null };

export function StatusBadge({ scope, value }: { scope: string; value: string }) {
  return <span className={`badge badge-${value}`}>{tEnum(scope, value)}</span>;
}

export function ProgressBar({ percent }: { percent: number }) {
  const value = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <div className="progress" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <div className="progress-fill" style={{ width: `${value}%` }} />
    </div>
  );
}

export function Alert({ children }: { children: ReactNode }) {
  return <p role="alert" className="error">{children}</p>;
}

/** A typed input for a definition field; the value is kept as raw text. */
export function FieldInput({
  spec,
  value,
  onChange,
  label,
}: {
  spec: FieldLike;
  value: string;
  onChange: (value: string) => void;
  label?: string;
}) {
  const text = label ?? spec.label;
  if (spec.type === "enum") {
    return (
      <label>
        {text}
        <select value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="" />
          {(spec.options ?? []).map((option) => (
            <option key={option} value={option}>{option}</option>
          ))}
        </select>
      </label>
    );
  }
  if (spec.type === "boolean") {
    return (
      <label>
        {text}
        <select value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="" />
          <option value="true">{tEnum("common", "yes")}</option>
          <option value="false">{tEnum("common", "no")}</option>
        </select>
      </label>
    );
  }
  const numeric = ["integer", "number", "money"].includes(spec.type);
  return (
    <label>
      {text}
      <input
        type={numeric ? "number" : spec.type === "date" ? "date" : "text"}
        step={spec.type === "integer" ? 1 : numeric ? "any" : undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

/** Converts raw input text to the API value for the field type (undefined = empty). */
export function parseFieldValue(spec: { type: string }, raw: string): unknown {
  if (raw.trim() === "") return undefined;
  if (["integer", "number", "money"].includes(spec.type)) return Number(raw);
  if (spec.type === "boolean") return raw === "true";
  return raw.trim();
}
