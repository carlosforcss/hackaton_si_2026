import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { t } from "../../i18n";
import { IconButton } from "./Button";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  /** Sheet width in px on desktop: 480 simple forms, 640 complex forms; "full" for the flow tester. */
  width?: 480 | 640 | "full";
  footer?: ReactNode;
  children: ReactNode;
};

/** Right-side sheet for create/edit; full-screen under 1024 px. */
export function Sheet({ open, onOpenChange, title, description, width = 480, footer, children }: Props) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="overlay" />
        <DialogPrimitive.Content
          className="sheet"
          style={width === "full" ? { width: "100%" } : { width }}
          aria-describedby={description ? undefined : undefined}
        >
          <header className="sheet-header">
            <DialogPrimitive.Title className="t-h2">{title}</DialogPrimitive.Title>
            <DialogPrimitive.Close asChild>
              <IconButton icon={X} label={t("common.close")} />
            </DialogPrimitive.Close>
          </header>
          {description ? (
            <DialogPrimitive.Description className="sheet-description ink-2">{description}</DialogPrimitive.Description>
          ) : (
            <DialogPrimitive.Description className="visually-hidden">{title}</DialogPrimitive.Description>
          )}
          <div className="sheet-body">{children}</div>
          {footer && <footer className="sheet-footer">{footer}</footer>}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
