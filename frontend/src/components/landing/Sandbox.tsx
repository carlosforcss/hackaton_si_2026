import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { t, tError } from "../../i18n";
import { ApiRequestError } from "../../lib/api";
import { formatTime } from "../../lib/format";
import { createSandbox, fetchSandbox, sandboxPhotoUrl } from "../../lib/sandbox";
import { SANDBOX_MAX_PHOTOS, SANDBOX_READING } from "../../mocks/sandboxReading";
import { Ficha } from "../domain/Ficha";
import { QrCode } from "../domain/QrCode";
import { Lectura, type LecturaField } from "../moments/Lectura";
import { Folio } from "./Folio";
import { Button, Identifier, StatusBadge } from "../ui";

const POLL_MS = 1500;
const CLOCK_MS = 15_000;

function errorCode(error: unknown): string {
  return error instanceof ApiRequestError ? error.code : "unknown";
}

/** Public demo expediente: the QR opens the portal on the visitor's phone; photos arrive here by polling. */
export function Sandbox() {
  const [sandbox, setSandbox] = useState<{ id: string; expires_at: string } | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const create = useMutation({ mutationFn: createSandbox, onSuccess: (created) => setSandbox(created) });

  const state = useQuery({
    queryKey: ["sandbox", sandbox?.id],
    queryFn: () => fetchSandbox(sandbox!.id),
    enabled: sandbox !== null,
    retry: false,
    // Polls only while the tab is visible (the default for background tabs) and stops once the sandbox is gone.
    refetchInterval: (query) => (query.state.error ? false : POLL_MS),
    refetchIntervalInBackground: false,
  });

  useEffect(() => {
    if (!sandbox) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), CLOCK_MS);
    return () => window.clearInterval(id);
  }, [sandbox]);

  const expiresAt = state.data?.expires_at ?? sandbox?.expires_at;
  const msLeft = expiresAt ? new Date(expiresAt).getTime() - now : null;
  const gone = (state.error && errorCode(state.error) === "sandbox.not_found") || (msLeft !== null && msLeft <= 0);
  const failure = create.error ? errorCode(create.error) : gone ? "sandbox.not_found" : state.error ? errorCode(state.error) : null;

  const photos = state.data?.photos ?? [];
  const latest = photos.length > 0 ? photos[photos.length - 1] : null;
  const acuse = state.data?.acuse ?? null;

  const fields = useMemo<LecturaField[]>(
    () =>
      SANDBOX_READING.map((f) => ({
        key: f.key,
        label: t(`landing.sandbox.field.${f.key}` as const),
        value: f.value,
        confidence: f.confidence,
        region: f.region,
      })),
    [],
  );

  const active = sandbox !== null && !gone;
  const badge = acuse
    ? { label: t("landing.sandbox.badge.acuse"), tone: "success" as const }
    : latest
      ? { label: t("landing.sandbox.badge.received"), tone: "brand" as const }
      : active
        ? { label: t("landing.sandbox.badge.waiting"), tone: "brand" as const }
        : { label: t("landing.sandbox.badge.idle"), tone: "neutral" as const };

  const minutes = msLeft === null ? 0 : Math.ceil(msLeft / 60_000);

  return (
    <section className="landing-section sandbox" id="pruebelo" aria-labelledby="sandbox-title">
      <div className="landing-container sandbox__grid">
        <div className="sandbox__side stack-4">
          <Folio n={2} />
          <h2 className="landing-h2" id="sandbox-title">
            {t("landing.sandbox.title")}
          </h2>
          <p className="t-body-lg ink-2">{t("landing.sandbox.body")}</p>

          {active && sandbox ? (
            <div className="sandbox__qr stack-3">
              <QrCode value={`${window.location.origin}/p/${sandbox.id}`} size={176} label={t("landing.sandbox.qrLabel")} />
              <p className="t-small ink-2">{t("landing.sandbox.scan")}</p>
              <p className="t-small num sandbox__expires">
                {minutes <= 1 ? t("landing.sandbox.expiresSoon") : t("landing.sandbox.expires", { n: minutes })}
              </p>
              <div>
                <Button variant="ghost" size="compact" loading={create.isPending} onClick={() => create.mutate()}>
                  {t("landing.sandbox.regenerate")}
                </Button>
              </div>
            </div>
          ) : (
            <div>
              <Button variant="secondary" loading={create.isPending} onClick={() => create.mutate()}>
                {t("landing.sandbox.generate")}
              </Button>
            </div>
          )}

          {failure && (
            <p className="t-small sandbox__error" role="alert">
              {tError(failure)}
            </p>
          )}
        </div>

        <div className="sandbox__view stack-4">
          <Ficha
            eyebrow={t("landing.sandbox.eyebrow")}
            title={t("landing.sandbox.ficha")}
            badge={<StatusBadge kind="case" value="open" label={badge.label} tone={badge.tone} />}
            meta={[
              { label: t("landing.sandbox.meta.photos"), value: t("landing.sandbox.meta.photosValue", { n: photos.length, max: SANDBOX_MAX_PHOTOS }) },
              { label: t("landing.sandbox.meta.expires"), value: active && expiresAt ? formatTime(expiresAt) : t("common.dash") },
              {
                label: t("landing.sandbox.meta.acuse"),
                value: acuse ? <Identifier value={acuse.folio} /> : t("landing.sandbox.meta.acusePending"),
              },
            ]}
          />

          {photos.length === 0 ? (
            <p className="t-ui ink-2 sandbox__empty">{active ? t("landing.sandbox.waiting") : t("landing.sandbox.idle")}</p>
          ) : (
            <section className="stack-3" aria-labelledby="sandbox-photos">
              <h3 className="t-h3" id="sandbox-photos">
                {t("landing.sandbox.photos")}
              </h3>
              <ul className="sandbox__photos">
                {photos.map((photo) => (
                  <li className="sandbox__photo" key={photo.n}>
                    <img
                      src={sandboxPhotoUrl(sandbox!.id, photo.n)}
                      alt={t("landing.sandbox.photo.alt", { n: photo.n })}
                      width={96}
                      height={72}
                      loading="lazy"
                    />
                    <div className="stack-2">
                      <span className="t-ui">{t("landing.sandbox.photo.title", { n: photo.n })}</span>
                      <Identifier value={photo.sha256} hash />
                      <span className="t-small ink-2 num">
                        {t("landing.sandbox.photo.meta", {
                          time: formatTime(photo.uploaded_at),
                          kb: Math.max(1, Math.round(photo.size / 1024)),
                        })}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
              {latest && (
                <div className="sandbox__reading stack-3">
                  <Lectura fields={fields} play={latest.n} title={t("landing.sandbox.photo.title", { n: latest.n })} />
                  <p className="t-micro ink-3">{t("landing.sandbox.reading")}</p>
                </div>
              )}
            </section>
          )}
          {acuse && (
            <p className="t-ui sandbox__acuse">
              {t("landing.sandbox.acuse.title")}{" "}
              <a href={`/verificar/${encodeURIComponent(acuse.folio)}/${acuse.hash}`}>{t("landing.sandbox.acuse.verify")}</a>
            </p>
          )}
          <span className="visually-hidden" aria-live="polite">
            {latest ? t("landing.sandbox.live.photo", { n: latest.n }) : ""}
          </span>
        </div>
      </div>
    </section>
  );
}
