import { Loader2, type LucideIcon } from "lucide-react";
import { forwardRef, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Icon } from "./Icon";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "link";
export type ButtonSize = "compact" | "default" | "large";

type Common = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  loading?: boolean;
  children?: ReactNode;
};

type AsButton = Common & ButtonHTMLAttributes<HTMLButtonElement> & { href?: undefined };
type AsLink = Common & AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };

function classes(variant: ButtonVariant, size: ButtonSize, extra?: string) {
  return ["btn", `btn-${variant}`, `btn-${size}`, extra].filter(Boolean).join(" ");
}

/** Button, or anchor styled as a button when `href` is given. `loading` keeps the width (spinner replaces the icon). */
export const Button = forwardRef<HTMLButtonElement | HTMLAnchorElement, AsButton | AsLink>(function Button(
  { variant = "secondary", size = "default", icon, loading = false, children, className, ...rest },
  ref,
) {
  const glyph = loading ? (
    <Loader2 size={16} strokeWidth={1.5} className="btn-spinner" aria-hidden="true" />
  ) : icon ? (
    <Icon icon={icon} />
  ) : null;
  const content = (
    <>
      {glyph}
      {children}
    </>
  );
  if ("href" in rest && rest.href !== undefined) {
    const { href, ...anchor } = rest as AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };
    return (
      <a ref={ref as React.Ref<HTMLAnchorElement>} href={href} className={classes(variant, size, className)} {...anchor}>
        {content}
      </a>
    );
  }
  const { disabled, type = "button", ...button } = rest as ButtonHTMLAttributes<HTMLButtonElement>;
  return (
    <button
      ref={ref as React.Ref<HTMLButtonElement>}
      type={type}
      className={classes(variant, size, className)}
      disabled={disabled}
      aria-busy={loading || undefined}
      {...button}
      onClick={loading ? (event) => event.preventDefault() : button.onClick}
    >
      {content}
    </button>
  );
});

type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  icon: LucideIcon;
  label: string;
  size?: ButtonSize;
  variant?: "ghost" | "secondary";
};

/** Icon-only button; `label` is the required accessible name. */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon, label, size = "default", variant = "ghost", className, type = "button", ...rest },
  ref,
) {
  return (
    <button ref={ref} type={type} aria-label={label} className={classes(variant, size, `btn-icon ${className ?? ""}`)} {...rest}>
      <Icon icon={icon} />
    </button>
  );
});
