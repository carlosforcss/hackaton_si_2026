import { useRef, type ClipboardEvent, type KeyboardEvent } from "react";
import { t } from "../../i18n";

export const CODE_LENGTH = 6;

type Props = {
  legend: string;
  /** Always CODE_LENGTH entries; "" for an empty cell. */
  cells: string[];
  onChange: (cells: string[]) => void;
  invalid?: boolean;
  describedBy?: string;
};

/** Six single-digit inputs: paste fills all, typing advances, Backspace on an empty cell retreats. */
export function CodeInput({ legend, cells, onChange, invalid, describedBy }: Props) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  function focusCell(index: number) {
    const target = refs.current[Math.max(0, Math.min(CODE_LENGTH - 1, index))];
    target?.focus();
    target?.select();
  }

  /** Writes `digits` from `start`; returns the next cell to focus. */
  function fill(start: number, digits: string): number {
    const next = [...cells];
    let index = start;
    for (const digit of digits) {
      if (index >= CODE_LENGTH) break;
      next[index++] = digit;
    }
    onChange(next);
    return index;
  }

  function handleChange(index: number, raw: string) {
    const digits = raw.replace(/\D/g, "");
    if (digits === "") {
      const next = [...cells];
      next[index] = "";
      onChange(next);
      return;
    }
    // Autofill (one-time-code) may deliver several digits into one cell.
    focusCell(fill(index, digits.length > 1 ? digits.slice(0, CODE_LENGTH) : digits.slice(-1)));
  }

  function handlePaste(index: number, event: ClipboardEvent<HTMLInputElement>) {
    const digits = event.clipboardData.getData("text").replace(/\D/g, "");
    if (digits === "") return;
    event.preventDefault();
    focusCell(fill(digits.length >= CODE_LENGTH ? 0 : index, digits.slice(0, CODE_LENGTH)));
  }

  function handleKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Backspace" && cells[index] === "" && index > 0) {
      event.preventDefault();
      const next = [...cells];
      next[index - 1] = "";
      onChange(next);
      focusCell(index - 1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      focusCell(index - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      focusCell(index + 1);
    }
  }

  return (
    <fieldset className="code-input">
      <legend>{legend}</legend>
      <div className="code-cells">
        {cells.map((cell, index) => (
          <input
            key={index}
            ref={(node) => {
              refs.current[index] = node;
            }}
            className="control code-cell"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="one-time-code"
            aria-label={t("auth.verify.digit", { n: index + 1 })}
            aria-invalid={invalid ? true : undefined}
            aria-describedby={describedBy}
            value={cell}
            onChange={(event) => handleChange(index, event.target.value)}
            onPaste={(event) => handlePaste(index, event)}
            onKeyDown={(event) => handleKeyDown(index, event)}
            onFocus={(event) => event.target.select()}
          />
        ))}
      </div>
    </fieldset>
  );
}
