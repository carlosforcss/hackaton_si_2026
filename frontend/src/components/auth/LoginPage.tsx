import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { t } from "../../i18n";
import { login, safeNext } from "../../lib/auth";
import { clearCachedMe } from "../../lib/useMe";
import { requestMagicLink } from "../../mocks/auth";
import { errorText } from "../errorMessage";
import { Button, Field, Input, MockNotice } from "../ui";
import { AuthLayout } from "./AuthLayout";
import { loginSchema, type LoginValues } from "./schemas";

export default function LoginPage() {
  const [next, setNext] = useState(() => safeNext(null));
  const [serverError, setServerError] = useState<string | null>(null);
  const [magic, setMagic] = useState<"idle" | "sending" | "sent">("idle");
  const {
    register,
    handleSubmit,
    trigger,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });

  // Prerendered page: the query string only exists in the browser.
  useEffect(() => {
    setNext(safeNext(new URLSearchParams(window.location.search).get("next")));
  }, []);

  async function onSubmit(values: LoginValues) {
    setServerError(null);
    try {
      await login(values.email.trim(), values.password);
      clearCachedMe();
      window.location.assign(next);
    } catch (err) {
      setServerError(errorText(err));
    }
  }

  async function sendMagicLink() {
    setServerError(null);
    if (!(await trigger("email"))) return;
    setMagic("sending");
    await requestMagicLink(getValues("email").trim());
    setMagic("sent");
  }

  return (
    <AuthLayout title={t("auth.login.title")} description={t("auth.login.description")}>
      <form className="auth-form" onSubmit={handleSubmit(onSubmit)} noValidate>
        <Field label={t("auth.login.email")} required error={errors.email?.message}>
          {(control) => <Input {...control} type="email" autoComplete="username" {...register("email")} />}
        </Field>
        <Field label={t("auth.login.password")} required error={errors.password?.message}>
          {(control) => <Input {...control} type="password" autoComplete="current-password" {...register("password")} />}
        </Field>
        {serverError && (
          <p role="alert" className="auth-error">
            {serverError}
          </p>
        )}
        <Button type="submit" variant="primary" size="large" className="auth-block" loading={isSubmitting}>
          {t("auth.login.submit")}
        </Button>
        <div className="auth-links">
          <a href="/recuperar">{t("auth.login.forgot")}</a>
        </div>
      </form>
      <Button
        type="button"
        variant="secondary"
        size="large"
        className="auth-block"
        loading={magic === "sending"}
        onClick={sendMagicLink}
      >
        {t("auth.login.magicLink")}
      </Button>
      {magic === "sent" && (
        <div className="stack-2">
          <p role="status" className="auth-status">
            {t("auth.login.magicLinkSent")}
          </p>
          <MockNotice message="auth.login.mockNotice" />
        </div>
      )}
      <p className="auth-note">{t("auth.login.externals")}</p>
      <div className="auth-links">
        <span className="ink-2">{t("auth.login.noAccount")}</span>
        <a href="/crear-cuenta">{t("auth.login.requestAccess")}</a>
      </div>
    </AuthLayout>
  );
}
