import { useEffect, useState } from "react";
import { t } from "../i18n";
import { fetchMe, logout, type User } from "../lib/auth";

export default function AppNav() {
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    fetchMe().then(setUser).catch(() => setUser(null));
  }, []);

  async function handleLogout() {
    try {
      await logout();
    } finally {
      window.location.assign("/");
    }
  }

  return (
    <nav className="site-nav">
      {user ? (
        <>
          <a href="/">{t("nav.pending")}</a>
          <a href="/expedientes">{t("nav.cases")}</a>
          {user.is_admin && <a href="/usuarios">{t("nav.users")}</a>}
          <button type="button" className="link-button" onClick={handleLogout}>
            {t("nav.logout")}
          </button>
        </>
      ) : (
        <>
          <a href="/login">{t("nav.login")}</a>
          <a href="/registro">{t("nav.register")}</a>
        </>
      )}
    </nav>
  );
}
