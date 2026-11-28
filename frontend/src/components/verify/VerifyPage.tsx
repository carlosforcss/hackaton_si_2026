import { useCallback, useEffect, useState } from "react";
import { t } from "../../i18n";
import { apiFetch } from "../../lib/api";
import { BRAND_NAME } from "../../lib/brand";
import { formatDateLong, formatTime } from "../../lib/format";
import { pathSegment } from "../../lib/route";
import { errorText } from "../errorMessage";
import { Verificacion, type VerificationStatus } from "../moments/Verificacion";
import { Button, DefinitionList, Skeleton } from "../ui";

type VerifyResult = {
  status: VerificationStatus;
  folio: string;
  organization: string | null;
  anchored_seq: number | null;
  anchored_at: string | null;
  events: number | null;
  broken_at: number | null;
};

type State =
  | { phase: "loading" }
  | { phase: "error"; message: string }
  | { phase: "done"; result: VerifyResult; hash: string };

function verifyDocument(folio: string, hash: string): Promise<VerifyResult> {
  return apiFetch(`/api/public/verify/${encodeURIComponent(folio)}/${encodeURIComponent(hash)}`);
}

/** `/verificar/:folio/:hash`: public, mobile first. Says in plain words whether a document matches the bitácora. */
export default function VerifyPage() {
  const [state, setState] = useState<State>({ phase: "loading" });
  const [attempt, setAttempt] = useState(0);

  const run = useCallback(async () => {
    const folio = decodeURIComponent(pathSegment(1) ?? "");
    const hash = decodeURIComponent(pathSegment(2) ?? "");
    setState({ phase: "loading" });
    try {
      const result = await verifyDocument(folio, hash);
      setState({ phase: "done", result, hash });
    } catch (error) {
      setState({ phase: "error", message: errorText(error) });
    }
  }, []);

  useEffect(() => {
    void run();
  }, [run, attempt]);

  let body;
  if (state.phase === "loading") {
    body = (
      <div className="verify-page-loading" role="status" aria-label={t("verifyPage.loading")}>
        <Skeleton height={28} width="80%" />
        <Skeleton height={20} rows={2} />
      </div>
    );
  } else if (state.phase === "error") {
    body = (
      <div className="stack-4">
        <p className="verify-page-error t-body" role="alert">
          {state.message}
        </p>
        <Button variant="secondary" size="large" onClick={() => setAttempt((value) => value + 1)}>
          {t("verifyPage.retry")}
        </Button>
      </div>
    );
  } else {
    const { result, hash } = state;
    const items = [
      ...(result.organization ? [{ label: t("verifyPage.organization"), value: result.organization }] : []),
      ...(result.events !== null ? [{ label: t("verifyPage.events"), value: t("verifyPage.eventsValue", { n: result.events }) }] : []),
      ...(result.anchored_at
        ? [
            {
              label: t("verifyPage.registered"),
              value: t("verifyPage.registeredValue", { date: formatDateLong(result.anchored_at), time: formatTime(result.anchored_at) }),
            },
          ]
        : []),
    ];
    body = (
      <div className="stack-5">
        <Verificacion
          status={result.status}
          folio={result.folio}
          hash={hash}
          date={result.anchored_at ?? undefined}
          brokenAt={result.broken_at ?? undefined}
        />
        {items.length > 0 && <DefinitionList items={items} columns={1} />}
      </div>
    );
  }

  return (
    <main className="verify-page">
      <div className="verify-page-column">
        <header className="verify-page-header">
          <a className="verify-page-wordmark" href="/">
            {BRAND_NAME}
          </a>
          <h1 className="t-h1">{t("verifyPage.title")}</h1>
          <p className="t-body ink-2">{t("verifyPage.subtitle")}</p>
        </header>
        {body}
        <footer className="verify-page-footer t-micro ink-3">{t("verifyPage.footer")}</footer>
      </div>
    </main>
  );
}
