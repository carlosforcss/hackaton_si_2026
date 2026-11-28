import { Search, UserRound } from "lucide-react";
import { useState } from "react";
import { t } from "../../i18n";
import type { User } from "../../lib/auth";
import type { Theme } from "../../lib/theme";
import { Avatar, Button, Icon, SegmentedControl, Sheet } from "../ui";
import { MAIN_NAV, SETTINGS_NAV, isActive } from "./nav";
import { useLogout, useThemePreference } from "./useSession";

const TABS = MAIN_NAV.slice(0, 2);
const OTHER = [...MAIN_NAV.slice(2), SETTINGS_NAV];

type Props = { pathname: string; user: User | null | undefined; onSearch: () => void };

/** Bottom tab bar under 768 px; "Cuenta" opens a sheet with the remaining sections, theme and logout. */
export function MobileTabBar({ pathname, user, onSearch }: Props) {
  const [accountOpen, setAccountOpen] = useState(false);
  const [theme, setTheme] = useThemePreference();
  const logout = useLogout();
  const name = user?.full_name || user?.email || "";
  return (
    <>
      <nav className="tabbar" aria-label={t("shell.mobile.label")}>
        {TABS.map((item) => (
          <a key={item.href} href={item.href} className="tabbar-item" aria-current={isActive(pathname, item.href) ? "page" : undefined}>
            <Icon icon={item.icon} size={20} />
            <span>{t(item.label)}</span>
          </a>
        ))}
        <button type="button" className="tabbar-item" onClick={onSearch}>
          <Icon icon={Search} size={20} />
          <span>{t("shell.mobile.search")}</span>
        </button>
        <button type="button" className="tabbar-item" onClick={() => setAccountOpen(true)}>
          <Icon icon={UserRound} size={20} />
          <span>{t("shell.mobile.account")}</span>
        </button>
      </nav>
      <Sheet open={accountOpen} onOpenChange={setAccountOpen} title={t("shell.mobile.account")} width={480}>
        <div className="stack-5">
          {user && (
            <div className="row">
              <Avatar name={name} size={40} />
              <div>
                <p className="t-ui">{name}</p>
                {user.full_name && <p className="ink-2 t-small">{user.email}</p>}
                <p className="ink-3 t-small">{user.entity_name}</p>
              </div>
            </div>
          )}
          <nav aria-label={t("shell.mobile.sections")}>
            <ul className="account-links">
              {OTHER.map((item) => (
                <li key={item.href}>
                  <a href={item.href} className="nav-item" aria-current={isActive(pathname, item.href) ? "page" : undefined}>
                    <Icon icon={item.icon} size={20} />
                    <span>{t(item.label)}</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div className="stack-2">
            <p className="t-small ink-2">{t("shell.user.theme")}</p>
            <SegmentedControl<Theme>
              value={theme}
              onValueChange={setTheme}
              label={t("shell.user.theme")}
              options={[
                { value: "light", label: t("theme.light") },
                { value: "dark", label: t("theme.dark") },
                { value: "system", label: t("theme.system") },
              ]}
            />
          </div>
          <Button variant="secondary" onClick={() => void logout()}>
            {t("shell.user.logout")}
          </Button>
        </div>
      </Sheet>
    </>
  );
}
