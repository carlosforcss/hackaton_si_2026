import type { LucideIcon } from "lucide-react";

type Props = {
  icon: LucideIcon;
  size?: 16 | 20;
  /** Accessible name; required when the icon stands alone. Omit for decorative icons next to text. */
  label?: string;
  className?: string;
};

export function Icon({ icon: Glyph, size = 16, label, className }: Props) {
  return (
    <Glyph
      size={size}
      strokeWidth={1.5}
      className={className}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? "img" : undefined}
      focusable="false"
    />
  );
}
