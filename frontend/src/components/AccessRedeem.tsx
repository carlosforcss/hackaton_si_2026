import { useEffect, useState } from "react";
import { t } from "../i18n";
import { redeemLink } from "../lib/access";
import { errorText } from "./errorMessage";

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
    <section>
      <h1>{t("access.title")}</h1>
      {state.kind === "checking" && <p>{t("access.checking")}</p>}
      {state.kind === "missing" && <p role="alert" className="error">{t("access.missingToken")}</p>}
      {state.kind === "failed" && <p role="alert" className="error">{state.message}</p>}
      {state.kind === "granted" && (
        <>
          <p role="status" className="success">{t("access.granted")}</p>
          <p className="actions"><a href="/">{t("access.continue")}</a></p>
        </>
      )}
    </section>
  );
}
