import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { t } from "../../i18n";
import { requestRecovery } from "../../mocks/auth";
import { Button, Field, Input, MockNotice } from "../ui";
import { AuthLayout } from "./AuthLayout";
import { recoverSchema, type RecoverValues } from "./schemas";

export default function RecoverPage() {
  const [sent, setSent] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RecoverValues>({ resolver: zodResolver(recoverSchema), defaultValues: { email: "" } });

  async function onSubmit(values: RecoverValues) {
    await requestRecovery(values.email.trim());
    setSent(true);
  }

  return (
    <AuthLayout title={t("auth.recover.title")} description={t("auth.recover.description")}>
      {sent ? (
        <div className="stack-3">
          <p role="status" className="auth-status">
            {t("auth.recover.sent")}
          </p>
          <MockNotice message="auth.recover.mockNotice" />
        </div>
      ) : (
        <form className="auth-form" onSubmit={handleSubmit(onSubmit)} noValidate>
          <Field label={t("auth.recover.email")} required error={errors.email?.message}>
            {(control) => <Input {...control} type="email" autoComplete="username" {...register("email")} />}
          </Field>
          <Button type="submit" variant="primary" size="large" className="auth-block" loading={isSubmitting}>
            {t("auth.recover.submit")}
          </Button>
        </form>
      )}
      <div className="auth-links">
        <a href="/entrar">{t("auth.recover.back")}</a>
      </div>
    </AuthLayout>
  );
}
