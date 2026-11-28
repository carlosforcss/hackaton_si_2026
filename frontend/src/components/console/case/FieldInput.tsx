import { t, tEnum } from "../../../i18n";
import { Field, Input, Select } from "../../ui";

export type FieldLike = { type: string; label: string; options?: string[] | null };

const NUMERIC = ["integer", "number", "money"];

/** A typed input for a definition field; the value is kept as raw text. */
export function FieldInput({
  spec,
  value,
  onChange,
  label,
  autoFocus,
}: {
  spec: FieldLike;
  value: string;
  onChange: (value: string) => void;
  label?: string;
  autoFocus?: boolean;
}) {
  const text = label ?? spec.label;
  if (spec.type === "enum" || spec.type === "boolean") {
    const options =
      spec.type === "boolean"
        ? [
            { value: "true", label: tEnum("common", "yes") },
            { value: "false", label: tEnum("common", "no") },
          ]
        : (spec.options ?? []).map((option) => ({ value: option, label: option }));
    return (
      <Field label={text}>
        {(control) => (
          <Select {...control} value={value} onChange={(event) => onChange(event.target.value)} autoFocus={autoFocus}>
            <option value="">{t("cd.field.enumEmpty")}</option>
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        )}
      </Field>
    );
  }
  const numeric = NUMERIC.includes(spec.type);
  return (
    <Field label={text}>
      {(control) => (
        <Input
          {...control}
          type={numeric ? "number" : spec.type === "date" ? "date" : "text"}
          step={spec.type === "integer" ? 1 : numeric ? "any" : undefined}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          autoFocus={autoFocus}
        />
      )}
    </Field>
  );
}

/** Converts raw input text to the API value for the field type (undefined = empty). */
export function parseFieldValue(spec: { type: string }, raw: string): unknown {
  if (raw.trim() === "") return undefined;
  if (NUMERIC.includes(spec.type)) return Number(raw);
  if (spec.type === "boolean") return raw === "true";
  return raw.trim();
}
