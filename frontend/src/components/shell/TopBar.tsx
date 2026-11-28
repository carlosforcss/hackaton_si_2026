import { Bell, Menu, Search } from "lucide-react";
import { t } from "../../i18n";
import type { User } from "../../lib/auth";
import { EmptyState, Icon, IconButton, Kbd, MockNotice, Popover } from "../ui";
import { UserMenu } from "./UserMenu";
import { useIsMac } from "./useSession";

type Props = {
  user: User | null | undefined;
  onSearch: () => void;
  collapsed: boolean;
  onToggleSidebar: () => void;
};

export function TopBar({ user, onSearch, collapsed, onToggleSidebar }: Props) {
  const mac = useIsMac();
  return (
    <header className="topbar">
      <IconButton
        icon={Menu}
        label={t(collapsed ? "shell.sidebar.expand" : "shell.sidebar.collapse")}
        className="topbar-menu"
        aria-expanded={!collapsed}
        onClick={onToggleSidebar}
      />
      <button type="button" className="topbar-search" onClick={onSearch}>
        <Icon icon={Search} />
        <span className="topbar-search-text">{t("shell.search.hint")}</span>
        <Kbd>{t(mac ? "shell.search.shortcutMac" : "shell.search.shortcutOther")}</Kbd>
      </button>
      <IconButton icon={Search} label={t("shell.search.button")} className="topbar-search-icon" onClick={onSearch} />
      <span className="spacer" />
      <span className="topbar-org" title={t("shell.org.label")}>
        {user?.entity_name ?? <span className="skeleton org-skeleton" aria-hidden="true" />}
      </span>
      <Popover trigger={<IconButton icon={Bell} label={t("shell.bell.label")} />} width={320}>
        <EmptyState title={t("shell.bell.empty")} secondary={<MockNotice />} />
      </Popover>
      <div className="topbar-user">
        <UserMenu user={user} />
      </div>
    </header>
  );
}
