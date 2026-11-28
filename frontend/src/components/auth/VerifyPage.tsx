import { useEffect, useId, useState, type FormEvent } from "react";
import { t } from "../../i18n";
import { useMe } from "../../lib/useMe";
import { verifyCode } from "../../mocks/auth";
import { Providers } from "../Providers";
import { Button, MockNotice } from "../ui";
import { AuthLayout } from "./AuthLayout";
import { CODE_LENGTH, CodeInput } from "./CodeInput";

function VerifyForm() {
  const me = useMe();
  const errorId = useId();
  const [cells, setCells] = useState<string[]>(() => Array(CODE_LENGTH).fill(""));
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  // No session: nothing to verify.
  useEffect(() => {
    if (me.isSuccess && me.data === null) window.location.assign("/entrar");
  }, [me.isSuccess, me.data]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const code = cells.join("");
    if (code.length < CODE_LENGTH) {
      setError(t("auth.validation.codeIncomplete"));
      return;
    }
    setError(null);
    setPending(true);
    await verifyCode(code);
    window.location.assign("/bienvenida/organizacion");
  }

  const email = me.data?.email;
  return (
    <AuthLayout
      title={t("auth.verify.title")}
      description={email ? t("auth.verify.descriptionEmail", { email }) : t("auth.verify.description")}
    >
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <CodeInput
          legend={t("auth.verify.legend")}
          cells={cells}
          onChange={(next) => {
            setCells(next);
            setError(null);
          }}
          invalid={error !== null}
          describedBy={error ? errorId : undefined}
        />
        {error && (
          <p id={errorId} role="alert" className="field-error">
            {error}
          </p>
        )}
        <Button type="submit" variant="primary" size="large" className="auth-block" loading={pending}>
          {t("auth.verify.submit")}
        </Button>
      </form>
      <MockNotice message="auth.verify.mockNotice" />
    </AuthLayout>
  );
}

export default function VerifyPage() {
  return (
    <Providers>
      <VerifyForm />
    </Providers>
  );
}
