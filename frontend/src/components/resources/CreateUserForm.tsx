import { useState, type FormEvent } from "react";
import { t } from "../../i18n";
import type { User } from "../../lib/auth";
import { createUser } from "../../lib/users";
import { errorText } from "../errorMessage";
import { Button, Check, Field, Input } from "../ui";

/** Admin-only creation of an internal user (content of the "Crear usuario" sheet). */
export function CreateUserForm({ onCreated }: { onCreated?: (user: User) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [roles, setRoles] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setStatus(null);
    const next: typeof errors = {};
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) next.email = t("createUser.errorEmail");
    if (password === "") next.password = t("createUser.errorPassword");
    setErrors(next);
    if (next.email || next.password) return;

    setPending(true);
    try {
      const created = await createUser({
        email: email.trim(),
        password,
        is_admin: isAdmin,
        full_name: fullName.trim() || undefined,
        roles: roles.split(",").map((role) => role.trim()).filter(Boolean),
      });
      setStatus(t("createUser.created", { email: created.email }));
      setEmail("");
      setPassword("");
      setFullName("");
      setRoles("");
      setIsAdmin(false);
      onCreated?.(created);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="res-form" noValidate onSubmit={handleSubmit}>
      <Field label={t("createUser.email")} required error={errors.email}>
        {(control) => <Input {...control} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />}
      </Field>
      <Field label={t("createUser.fullName")} required={false}>
        {(control) => <Input {...control} type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={200} />}
      </Field>
      <Field label={t("createUser.roles")} required={false} helper={t("createUser.rolesHelper")}>
        {(control) => <Input {...control} type="text" value={roles} onChange={(e) => setRoles(e.target.value)} autoComplete="off" />}
      </Field>
      <Field label={t("createUser.password")} required helper={t("createUser.passwordHelper")} error={errors.password}>
        {(control) => <Input {...control} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />}
      </Field>
      <Check label={t("createUser.isAdmin")} checked={isAdmin} onChange={(e) => setIsAdmin(e.target.checked)} />
      {error && (
        <p role="alert" className="res-error">
          {error}
        </p>
      )}
      {status && (
        <p role="status" className="ink-2">
          {status}
        </p>
      )}
      <div>
        <Button type="submit" variant="primary" loading={pending}>
          {t("createUser.submit")}
        </Button>
      </div>
    </form>
  );
}
