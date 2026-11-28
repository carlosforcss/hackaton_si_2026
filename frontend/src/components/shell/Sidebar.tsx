import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { t } from "../../i18n";
import { BRAND_NAME } from "../../lib/brand";
import { Icon, IconButton, Tooltip } from "../ui";
import { MAIN_NAV, SETTINGS_NAV, isActive, type NavItem } from "./nav";

type Props = { pathname: string; collapsed: boolean; canToggle: boolean; onToggle: () => void };

function Item({ item, pathname, collapsed }: { item: NavItem; pathname: string; collapsed: boolean }) {
  const active = isActive(pathname, item.href);
  const label = t(item.label);
  const link = (
    <a href={item.href} className="nav-item" aria-current={active ? "page" : undefined} aria-label={collapsed ? label : undefined}>
      <Icon icon={item.icon} size={20} />
      {!collapsed && <span>{label}</span>}
    </a>
  );
  return collapsed ? (
    <Tooltip content={label} side="right">
      {link}
    </Tooltip>
  ) : (
    link
  );
}

export function Sidebar({ pathname, collapsed, canToggle, onToggle }: Props) {
  return (
    <aside className="sidebar">
      <a href="/pendientes" className="sidebar-brand" aria-label={BRAND_NAME}>
        {collapsed ? BRAND_NAME.charAt(0) : BRAND_NAME}
      </a>
      <nav className="sidebar-nav" aria-label={t("shell.nav.label")}>
        <ul>
          {MAIN_NAV.map((item) => (
            <li key={item.href}>
              <Item item={item} pathname={pathname} collapsed={collapsed} />
            </li>
          ))}
        </ul>
        <ul className="sidebar-bottom">
          <li>
            <Item item={SETTINGS_NAV} pathname={pathname} collapsed={collapsed} />
          </li>
          {canToggle && (
            <li>
              <IconButton
                icon={collapsed ? PanelLeftOpen : PanelLeftClose}
                label={t(collapsed ? "shell.sidebar.expand" : "shell.sidebar.collapse")}
                onClick={onToggle}
              />
            </li>
          )}
        </ul>
      </nav>
    </aside>
  );
}
