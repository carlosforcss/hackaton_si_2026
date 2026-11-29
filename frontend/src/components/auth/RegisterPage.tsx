import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { t } from "../../i18n";
import { registerEntity } from "../../lib/auth";
import { clearCachedMe } from "../../lib/useMe";
import { errorText } from "../errorMessage";
import { Button, Check, Field, Input } from "../ui";
import { AuthLayout } from "./AuthLayout";
import { PasswordChecklist } from "./PasswordChecklist";
import { registerSchema, type RegisterValues } from "./schemas";

export default function RegisterPage() {
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { full_name: "", entity_name: "", email: "", password: "", accept: false as unknown as true },
  });
  const password = watch("password");

  async function onSubmit(values: RegisterValues) {
    setServerError(null);
    try {
      await registerEntity({
        entity_name: values.entity_name.trim(),
        full_name: values.full_name.trim(),
        email: values.email.trim(),
        password: values.password,
      });
      clearCachedMe();
      window.location.assign("/bienvenida/organizacion");
    } catch (err) {
      setServerError(errorText(err));
    }
  }

  return (
    <AuthLayout title={t("auth.register.title")} description={t("auth.register.description")}>
      <form className="auth-form" onSubmit={handleSubmit(onSubmit)} noValidate>
        <Field label={t("auth.register.fullName")} required error={errors.full_name?.message}>
          {(control) => <Input {...control} autoComplete="name" maxLength={200} {...register("full_name")} />}
        </Field>
        <Field label={t("auth.register.entityName")} required error={errors.entity_name?.message}>
          {(control) => <Input {...control} autoComplete="organization" maxLength={200} {...register("entity_name")} />}
        </Field>
        <Field label={t("auth.register.email")} required error={errors.email?.message}>
          {(control) => <Input {...control} type="email" autoComplete="username" {...register("email")} />}
        </Field>
        <Field label={t("auth.register.password")} required error={errors.password?.message}>
          {(control) => <Input {...control} type="password" autoComplete="new-password" {...register("password")} />}
        </Field>
        <PasswordChecklist value={password} />
        <div className="stack-2">
          <Check label={t("auth.register.accept")} aria-invalid={errors.accept ? true : undefined} {...register("accept")} />
          {errors.accept && (
            <p role="alert" className="field-error">
              {errors.accept.message}
            </p>
          )}
        </div>
        {serverError && (
          <p role="alert" className="auth-error">
            {serverError}
          </p>
        )}
        <Button type="submit" variant="primary" size="large" className="auth-block" loading={isSubmitting}>
          {t("auth.register.submit")}
        </Button>
      </form>
      <div className="auth-links">
        <span className="ink-2">{t("auth.register.hasAccount")}</span>
        <a href="/entrar">{t("auth.register.login")}</a>
      </div>
    </AuthLayout>
  );
}
