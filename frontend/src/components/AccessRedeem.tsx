import { useEffect, useState } from "react";
import { t } from "../i18n";
import { redeemLink } from "../lib/access";
import { AuthLayout } from "./auth/AuthLayout";
import { errorText } from "./errorMessage";
import { Button } from "./ui";

type State =
  | { kind: "checking" }
  | { kind: "missing" }
  | { kind: "granted" }
  | { kind: "failed"; message: string };

export default function AccessRedeem() {
  const [state, setState] = useState<State>({ kind: "checking" });

  useEffect(() => {
    const token = window.location.hash.slice(1);
    // The secret never stays in the address bar, whatever the outcome.
    window.history.replaceState(null, "", window.location.pathname);
    if (!token) {
      setState({ kind: "missing" });
      return;
    }
    redeemLink(token)
      .then(() => setState({ kind: "granted" }))
      .catch((err) => setState({ kind: "failed", message: errorText(err) }));
  }, []);

  return (
    <AuthLayout title={t("access.title")}>
      {state.kind === "checking" && <p className="auth-status">{t("access.checking")}</p>}
      {state.kind === "missing" && (
        <p role="alert" className="auth-error">
          {t("access.missingToken")}
        </p>
      )}
      {state.kind === "failed" && (
        <p role="alert" className="auth-error">
          {state.message}
        </p>
      )}
      {state.kind === "granted" && (
        <>
          <p role="status" className="auth-status">
            {t("access.granted")}
          </p>
          <Button href="/" variant="primary" size="large" className="auth-block">
            {t("access.continue")}
          </Button>
        </>
      )}
      {(state.kind === "missing" || state.kind === "failed") && (
        <div className="auth-links">
          <a href="/entrar">{t("access.toLogin")}</a>
        </div>
      )}
    </AuthLayout>
  );
}
