import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { LogOut } from "lucide-react";
import { t } from "../../i18n";
import type { Theme } from "../../lib/theme";
import type { User } from "../../lib/auth";
import { Avatar, Icon } from "../ui";
import { useLogout, useThemePreference } from "./useSession";

const THEMES: Theme[] = ["light", "dark", "system"];

export function UserMenu({ user }: { user: User | null | undefined }) {
  const [theme, setTheme] = useThemePreference();
  const logout = useLogout();
  const name = user?.full_name || user?.email || "";
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild disabled={!user}>
        <button type="button" className="avatar-button" aria-label={t("shell.user.menu")}>
          {user ? <Avatar name={name} size={32} /> : <span className="skeleton avatar-skeleton" aria-hidden="true" />}
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="menu" align="end" sideOffset={6}>
          <DropdownMenu.Label className="menu-label">
            <strong className="user-menu-name">{name}</strong>
            {user?.full_name && <span className="user-menu-email">{user.email}</span>}
          </DropdownMenu.Label>
          <DropdownMenu.Separator className="menu-separator" />
          <DropdownMenu.Label className="menu-label">{t("shell.user.theme")}</DropdownMenu.Label>
          <DropdownMenu.RadioGroup value={theme} onValueChange={(value) => setTheme(value as Theme)}>
            {THEMES.map((value) => (
              <DropdownMenu.RadioItem key={value} value={value} className="menu-item menu-radio">
                <DropdownMenu.ItemIndicator className="menu-indicator" />
                {t(`theme.${value}`)}
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
          <DropdownMenu.Separator className="menu-separator" />
          <DropdownMenu.Item className="menu-item" onSelect={() => void logout()}>
            <Icon icon={LogOut} />
            {t("shell.user.logout")}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
