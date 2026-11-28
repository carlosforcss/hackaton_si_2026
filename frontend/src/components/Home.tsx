import { useCallback, useEffect, useState } from "react";
import { t } from "../i18n";
import { fetchMe, logout, type User } from "../lib/auth";
import { errorText } from "./errorMessage";

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setUser(await fetchMe());
      setError(null);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleLogout() {
    try {
      await logout();
    } catch (err) {
      setError(errorText(err));
      return;
    }
    setLoading(true);
    await load();
  }

  if (loading) return <p>{t("common.loading")}</p>;

  return (
    <section>
      <h1>{t("home.title")}</h1>
      <p className="muted">{t("app.tagline")}</p>
      {error && <p role="alert" className="error">{error}</p>}
      {user ? (
        <>
          <p>{t("home.greeting", { email: user.email })}</p>
          <p>{t("home.entity", { name: user.entity_name })}</p>
          <p className="actions">
            {user.is_admin && <a href="/usuarios">{t("nav.users")}</a>}
            <button type="button" onClick={handleLogout}>{t("nav.logout")}</button>
          </p>
        </>
      ) : (
        <>
          <p>{t("home.loginPrompt")}</p>
          <p className="actions">
            <a href="/login">{t("nav.login")}</a>
            <a href="/registro">{t("nav.register")}</a>
          </p>
        </>
      )}
    </section>
  );
}
