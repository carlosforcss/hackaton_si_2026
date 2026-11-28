import { useState } from "react";
import { t } from "../../i18n";
import { Tooltip } from "./Tooltip";

type Props = {
  value: string;
  /** Shortens to 10 characters; the full value stays in the tooltip and is what gets copied. */
  hash?: boolean;
};

/** Mono identifier (folio, RFC, CURP, CLABE, hash) with copy on click. */
export function Identifier({ value, hash = false }: Props) {
  const [copied, setCopied] = useState(false);
  const shown = hash && value.length > 10 ? value.slice(0, 10) : value;
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable (insecure context): nothing to confirm.
    }
  }
  const content = copied ? t("common.copied") : hash ? value : t("common.copy");
  return (
    <Tooltip content={content} open={copied ? true : undefined}>
      <button type="button" className="identifier" onClick={(event) => { event.stopPropagation(); void copy(); }}>
        {shown}
      </button>
    </Tooltip>
  );
}
