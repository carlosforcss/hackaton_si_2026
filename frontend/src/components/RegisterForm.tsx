import { useState, type FormEvent } from "react";
import { t } from "../i18n";
import { registerEntity } from "../lib/auth";
import { errorText } from "./errorMessage";

export default function RegisterForm() {
  const [entityName, setEntityName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      await registerEntity({ entity_name: entityName, email, password });
      window.location.assign("/");
    } catch (err) {
      setError(errorText(err));
      setPending(false);
    }
  }

  return (
    <section>
      <h1>{t("register.title")}</h1>
      <form onSubmit={handleSubmit}>
        <label>
          {t("register.entityName")}
          <input type="text" value={entityName} onChange={(e) => setEntityName(e.target.value)} maxLength={200} required />
        </label>
        <label>
          {t("login.email")}
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
        </label>
        <label>
          {t("login.password")}
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" required />
        </label>
        {error && <p role="alert" className="error">{error}</p>}
        <button type="submit" disabled={pending}>
          {pending ? t("register.submitting") : t("register.submit")}
        </button>
      </form>
      <p className="muted">
        {t("register.hasAccount")} <a href="/login">{t("nav.login")}</a>
      </p>
    </section>
  );
}
