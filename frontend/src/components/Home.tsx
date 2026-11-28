import { useCallback, useEffect, useState } from "react";
import { t } from "../i18n";
import { fetchMe, type User } from "../lib/auth";
import { errorText } from "./errorMessage";
import Inbox from "./Inbox";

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

  if (loading) return <p>{t("common.loading")}</p>;

  if (!user) {
    return (
      <section>
        <h1>{t("home.title")}</h1>
        <p className="muted">{t("app.tagline")}</p>
        {error && <p role="alert" className="error">{error}</p>}
        <p>{t("home.loginPrompt")}</p>
        <p className="actions">
          <a href="/login">{t("nav.login")}</a>
          <a href="/registro">{t("nav.register")}</a>
        </p>
      </section>
    );
  }

  return (
    <section>
      {error && <p role="alert" className="error">{error}</p>}
      <p className="muted">
        {t("home.greeting", { email: user.email })} · {t("home.entity", { name: user.entity_name })}
      </p>
      <Inbox />
    </section>
  );
}
