import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { t } from "../../i18n";

type FieldProps = {
  label: string;
  /** Marks the field as required; otherwise "(opcional)" is appended. */
  required?: boolean;
  helper?: string;
  error?: string;
  /** Render function receives the ids/aria props to spread on the control. */
  children: (control: { id: string; "aria-describedby"?: string; "aria-invalid"?: true }) => ReactNode;
};

export function Field({ label, required, helper, error, children }: FieldProps) {
  const id = useId();
  const noteId = `${id}-note`;
  const note = error ?? helper;
  return (
    <div className="field">
      <label htmlFor={id} className="field-label">
        {label}
        {required === false && <span className="field-optional"> {t("common.optional")}</span>}
      </label>
      {children({ id, "aria-describedby": note ? noteId : undefined, "aria-invalid": error ? true : undefined })}
      {note && (
        <p id={noteId} className={error ? "field-error" : "field-helper"} role={error ? "alert" : undefined}>
          {note}
        </p>
      )}
    </div>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...rest },
  ref,
) {
  return <input ref={ref} className={`control ${className ?? ""}`} {...rest} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea(
  { className, rows = 3, ...rest },
  ref,
) {
  return <textarea ref={ref} rows={rows} className={`control control-area ${className ?? ""}`} {...rest} />;
});

/** Native select styled with tokens. */
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select(
  { className, children, ...rest },
  ref,
) {
  return (
    <select ref={ref} className={`control control-select ${className ?? ""}`} {...rest}>
      {children}
    </select>
  );
});

type CheckProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { label: ReactNode; type?: "checkbox" | "radio" };

export const Check = forwardRef<HTMLInputElement, CheckProps>(function Check({ label, type = "checkbox", className, ...rest }, ref) {
  return (
    <label className={`check ${className ?? ""}`}>
      <input ref={ref} type={type} {...rest} />
      <span>{label}</span>
    </label>
  );
});
