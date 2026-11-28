import * as DialogPrimitive from "@radix-ui/react-dialog";
import type { ReactNode } from "react";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  footer?: ReactNode;
  wide?: boolean;
  children?: ReactNode;
};

/** Modal: only for destructive confirmation, the publish diff and the shortcuts list. */
export function Dialog({ open, onOpenChange, title, description, footer, wide, children }: Props) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="overlay" />
        <DialogPrimitive.Content className={`dialog ${wide ? "dialog-wide" : ""}`}>
          <DialogPrimitive.Title className="t-h2">{title}</DialogPrimitive.Title>
          {description ? (
            <DialogPrimitive.Description className="ink-2">{description}</DialogPrimitive.Description>
          ) : (
            <DialogPrimitive.Description className="visually-hidden">{title}</DialogPrimitive.Description>
          )}
          {children && <div className="dialog-body">{children}</div>}
          {footer && <footer className="dialog-footer">{footer}</footer>}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
