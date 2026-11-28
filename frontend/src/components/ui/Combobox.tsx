import * as PopoverPrimitive from "@radix-ui/react-popover";
import { Command } from "cmdk";
import { Check, ChevronDown } from "lucide-react";
import { useState } from "react";
import { t } from "../../i18n";

/** Below this many options the search box is noise. */
const SEARCH_FROM = 7;

type Props = {
  id?: string;
  value: string;
  onValueChange: (value: string) => void;
  options: { value: string; label: string }[];
  /** Allow typing a value that is not in `options` (free-text roles). */
  freeText?: boolean;
  placeholder?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
};

/** Radix Popover + cmdk. */
export function Combobox({ id, value, onValueChange, options, freeText, placeholder, ...aria }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const current = options.find((option) => option.value === value);
  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Trigger asChild>
        <button id={id} type="button" role="combobox" aria-expanded={open} className="control control-select combobox-trigger" {...aria}>
          <span className={current && value !== "" ? "combobox-value" : "combobox-value ink-3"}>{current?.label ?? (value || placeholder)}</span>
          <ChevronDown size={16} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content className="popover combobox-content" align="start" sideOffset={4}>
          <Command shouldFilter>
            {(freeText || options.length > SEARCH_FROM) && (
              <Command.Input value={query} onValueChange={setQuery} className="control" placeholder={t("common.search")} />
            )}
            <Command.List className="combobox-list">
              <Command.Empty className="combobox-empty ink-3">{t("common.noResults")}</Command.Empty>
              {options.map((option) => (
                <Command.Item
                  key={option.value}
                  value={option.label}
                  className="combobox-item"
                  onSelect={() => {
                    onValueChange(option.value);
                    setOpen(false);
                    setQuery("");
                  }}
                >
                  <span>{option.label}</span>
                  {option.value === value && <Check size={16} strokeWidth={1.75} aria-hidden="true" />}
                </Command.Item>
              ))}
              {freeText && query.trim() && !options.some((option) => option.value === query.trim()) && (
                <Command.Item
                  value={`__free__${query}`}
                  className="combobox-item"
                  onSelect={() => {
                    onValueChange(query.trim());
                    setOpen(false);
                    setQuery("");
                  }}
                >
                  {query.trim()}
                </Command.Item>
              )}
            </Command.List>
          </Command>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
