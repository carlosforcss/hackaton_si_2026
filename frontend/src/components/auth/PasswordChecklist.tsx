import { Check, Circle } from "lucide-react";
import { t } from "../../i18n";
import { Icon } from "../ui";
import { passwordRules } from "./schemas";

/** Live list of the backend's password rules. */
export function PasswordChecklist({ value }: { value: string }) {
  return (
    <div className="stack-2">
      <p className="t-small ink-2">{t("auth.password.rules")}</p>
      <ul className="password-rules">
        {passwordRules.map((rule) => {
          const met = value.length > 0 && rule.ok(value);
          return (
            <li key={rule.label} data-met={met}>
              <Icon icon={met ? Check : Circle} />
              <span>{t(rule.label)}</span>
              <span className="visually-hidden">{met ? t("auth.password.met") : t("auth.password.unmet")}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
