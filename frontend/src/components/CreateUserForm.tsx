import { useEffect, useState, type FormEvent } from "react";
import { t, tError } from "../i18n";
import { fetchMe, type User } from "../lib/auth";
import { createUser } from "../lib/users";
import { errorText } from "./errorMessage";

export default function CreateUserForm() {
  const [me, setMe] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [roles, setRoles] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    fetchMe()
      .then((user) => {
        if (user === null) {
          window.location.assign("/login");
          return;
        }
        setMe(user);
      })
      .catch((err) => setError(errorText(err)))
      .finally(() => setLoading(false));
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setStatus(null);
    try {
      const created = await createUser({
        email,
        password,
        is_admin: isAdmin,
        full_name: fullName.trim() || undefined,
        roles: roles.split(",").map((role) => role.trim()).filter(Boolean),
      });
      setStatus(t("users.created", { email: created.email }));
      setEmail("");
      setPassword("");
      setFullName("");
      setRoles("");
      setIsAdmin(false);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPending(false);
    }
  }

  if (loading) return <p>{t("common.loading")}</p>;
  if (error && !me) return <p role="alert" className="error">{error}</p>;
  if (!me) return null;
  if (!me.is_admin) return <p role="alert" className="error">{tError("auth.admin_required")}</p>;

  return (
    <section>
      <h1>{t("users.title")}</h1>
      <form onSubmit={handleSubmit}>
        <label>
          {t("users.email")}
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" required />
        </label>
        <label>
          {t("users.fullName")}
          <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={200} />
        </label>
        <label>
          {t("users.roles")}
          <input type="text" value={roles} onChange={(e) => setRoles(e.target.value)} />
          <span className="muted small">{t("users.rolesHint")}</span>
        </label>
        <label>
          {t("users.password")}
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" required />
        </label>
        <label className="checkbox">
          <input type="checkbox" checked={isAdmin} onChange={(e) => setIsAdmin(e.target.checked)} />
          {t("users.isAdmin")}
        </label>
        {error && <p role="alert" className="error">{error}</p>}
        {status && <p role="status" className="success">{status}</p>}
        <button type="submit" disabled={pending}>{t("users.submit")}</button>
      </form>
    </section>
  );
}
