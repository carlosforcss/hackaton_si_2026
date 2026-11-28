import { useState, type FormEvent } from "react";
import { t } from "../i18n";
import { login } from "../lib/auth";
import { errorText } from "./errorMessage";

export default function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      await login(email, password);
      window.location.assign("/");
    } catch (err) {
      setError(errorText(err));
      setPending(false);
    }
  }

  return (
    <section>
      <h1>{t("login.title")}</h1>
      <form onSubmit={handleSubmit}>
        <label>
          {t("login.email")}
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
        </label>
        <label>
          {t("login.password")}
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        </label>
        {error && <p role="alert" className="error">{error}</p>}
        <button type="submit" disabled={pending}>
          {pending ? t("login.submitting") : t("login.submit")}
        </button>
      </form>
      <p className="muted">
        {t("login.noAccount")} <a href="/registro">{t("nav.register")}</a>
      </p>
    </section>
  );
}
