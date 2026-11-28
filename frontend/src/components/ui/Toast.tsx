import * as ToastPrimitive from "@radix-ui/react-toast";
import { X } from "lucide-react";
import { t } from "../../i18n";
import { dismissToast, useToasts } from "../../lib/toast";
import { Button, IconButton } from "./Button";

/** Mount once (Providers). Bottom-right, 5 s, polite live region. */
export function Toaster() {
  const toasts = useToasts();
  return (
    <ToastPrimitive.Provider duration={5000} label={t("toast.region")}>
      {toasts.map((item) => (
        <ToastPrimitive.Root key={item.id} className="toast" onOpenChange={(open) => !open && dismissToast(item.id)}>
          <ToastPrimitive.Title className="t-ui">{item.title}</ToastPrimitive.Title>
          {item.undo && (
            <ToastPrimitive.Action altText={t("toast.undo")} asChild>
              <Button variant="link" size="compact" onClick={item.undo}>
                {t("toast.undo")}
              </Button>
            </ToastPrimitive.Action>
          )}
          <ToastPrimitive.Close asChild>
            <IconButton icon={X} label={t("common.close")} size="compact" />
          </ToastPrimitive.Close>
        </ToastPrimitive.Root>
      ))}
      <ToastPrimitive.Viewport className="toast-viewport" />
    </ToastPrimitive.Provider>
  );
}
