import { Plus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { t } from "../../i18n";
import { deepEqual } from "../../lib/definitionDiff";
import { Button, Check, Field, IconButton, Input, Textarea } from "../ui";

type Aria = { id?: string; "aria-describedby"?: string; "aria-invalid"?: true };

/** Integer input: empty means "not set". */
export function NumberInput({
  value,
  onChange,
  min = 1,
  disabled,
  ...aria
}: { value: number | undefined; onChange: (value: number | undefined) => void; min?: number; disabled?: boolean } & Aria) {
  return (
    <Input
      {...aria}
      type="number"
      inputMode="numeric"
      min={min}
      step={1}
      disabled={disabled}
      value={value ?? ""}
      onChange={(event) => {
        const raw = event.target.value;
        if (raw === "") return onChange(undefined);
        const parsed = Math.trunc(Number(raw));
        if (Number.isFinite(parsed)) onChange(parsed);
      }}
    />
  );
}

/** Multi-select as a list of checkboxes. */
export function CheckList<T extends string>({
  legend,
  options,
  values,
  onChange,
  empty,
  disabled,
}: {
  legend: string;
  options: { value: T; label: string }[];
  values: T[];
  onChange: (values: T[]) => void;
  empty?: string;
  disabled?: boolean;
}) {
  return (
    <fieldset className="designer-checklist">
      <legend className="field-label">{legend}</legend>
      {options.length === 0 && empty && <p className="field-helper">{empty}</p>}
      {options.map((option) => (
        <Check
          key={option.value}
          label={option.label}
          disabled={disabled}
          checked={values.includes(option.value)}
          onChange={(event) =>
            onChange(event.target.checked ? [...values, option.value] : values.filter((value) => value !== option.value))
          }
        />
      ))}
    </fieldset>
  );
}

/** JSON object editor for `when` conditions: invalid text shows an error and is not applied. */
export function JsonField({
  label,
  value,
  onChange,
  disabled,
  helper,
}: {
  label: string;
  value: Record<string, unknown> | undefined;
  onChange: (value: Record<string, unknown> | undefined) => void;
  disabled?: boolean;
  helper?: string;
}) {
  const [text, setText] = useState(() => (value ? JSON.stringify(value, null, 2) : ""));
  const [error, setError] = useState<string>();

  // Follow external changes (undo, another selection) that the current text does not already express.
  useEffect(() => {
    if (error) return;
    let current: unknown;
    try {
      current = text.trim() ? JSON.parse(text) : undefined;
    } catch {
      return;
    }
    if (!deepEqual(current, value)) setText(value ? JSON.stringify(value, null, 2) : "");
  }, [value, text, error]);

  return (
    <Field label={label} required={false} helper={helper} error={error}>
      {(props) => (
        <Textarea
          {...props}
          className="mono"
          rows={4}
          spellCheck={false}
          disabled={disabled}
          value={text}
          onChange={(event) => {
            const next = event.target.value;
            setText(next);
            if (!next.trim()) {
              setError(undefined);
              return onChange(undefined);
            }
            try {
              const parsed: unknown = JSON.parse(next);
              if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
                setError(undefined);
                onChange(parsed as Record<string, unknown>);
              } else {
                setError(t("designer.json.notObject"));
              }
            } catch {
              setError(t("designer.json.invalid"));
            }
          }}
        />
      )}
    </Field>
  );
}

/** Editable list of strings (checklist items, enum options). */
export function StringList({
  legend,
  values,
  onChange,
  addLabel,
  itemLabel,
  disabled,
}: {
  legend: string;
  values: string[];
  onChange: (values: string[]) => void;
  addLabel: string;
  itemLabel: (index: number) => string;
  disabled?: boolean;
}) {
  return (
    <fieldset className="designer-checklist">
      <legend className="field-label">{legend}</legend>
      {values.map((item, index) => (
        <div className="row" key={index}>
          <Input
            aria-label={itemLabel(index + 1)}
            value={item}
            disabled={disabled}
            onChange={(event) => onChange(values.map((current, at) => (at === index ? event.target.value : current)))}
          />
          {!disabled && (
            <IconButton
              icon={X}
              label={t("designer.list.remove")}
              onClick={() => onChange(values.filter((_, at) => at !== index))}
            />
          )}
        </div>
      ))}
      {!disabled && (
        <Button variant="ghost" size="compact" icon={Plus} onClick={() => onChange([...values, ""])}>
          {addLabel}
        </Button>
      )}
    </fieldset>
  );
}
