import { Info } from "lucide-react";
import { t, type MessageKey } from "../../i18n";
import { Icon } from "./Icon";

/** Shown on every screen backed (even partly) by src/mocks. */
export function MockNotice({ message }: { message?: MessageKey }) {
  return (
    <p className="mock-notice">
      <Icon icon={Info} />
      {t(message ?? "common.mockNotice")}
    </p>
  );
}
