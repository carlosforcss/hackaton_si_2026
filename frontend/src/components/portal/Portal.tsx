import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { t } from "../../i18n";
import { ApiRequestError } from "../../lib/api";
import { fetchSandbox, sandboxPhotoUrl, type SandboxAcuse, type SandboxState } from "../../lib/sandbox";
import { fetchPortal, type PortalData } from "../../lib/portal";
import { ORG_TEXT_ON_COLOR, orgColorHex, useOrgProfile } from "../../mocks/orgProfile";
import { PORTAL_DEMO } from "../../mocks/portalDemo";
import { errorText } from "../errorMessage";
import { Button, Skeleton } from "../ui";
import { buildDemoAcuse, issueSandboxAcuse, preparePhoto, readDataUrl, sha256Bytes, uploadSandboxPhoto } from "./api";
import { LinkPortal } from "./LinkPortal";
import {
  AcuseScreen,
  PhotoScreen,
  SignatureScreen,
  TASKS,
  WelcomeScreen,
  type PortalPhoto,
  type TaskKey,
} from "./screens";

type Props = {
  /** Capability token of `/p/<token>`. `demo` runs the in-memory case. */
  token: string;
  /** Inside a phone frame (landing): in-memory demo data, no network. */
  embedded?: boolean;
};

type Mode = { kind: "sandbox"; id: string } | { kind: "memory" };

type Resolution =
  | { status: "loading" }
  | { status: "invalid" }
  | { status: "error"; message: string }
  | { status: "ready"; mode: Mode; contactName: string | null; snapshot: SandboxState | null }
  | { status: "expired" }
  | { status: "link"; data: PortalData };

type Screen = "welcome" | TaskKey | "acuse";

const MEMORY_READY: Resolution = {
  status: "ready",
  mode: { kind: "memory" },
  contactName: PORTAL_DEMO.contactName,
  snapshot: null,
};

/** Demo sandbox first, then a real personal link, else the link is invalid. */
async function resolveToken(token: string): Promise<Resolution> {
  if (!token) return { status: "invalid" };
  try {
    const snapshot = await fetchSandbox(token);
    return { status: "ready", mode: { kind: "sandbox", id: token }, contactName: null, snapshot };
  } catch (error) {
    if (error instanceof ApiRequestError && (error.status === 0 || error.status === 429)) {
      return { status: "error", message: errorText(error) };
    }
  }
  try {
    return { status: "link", data: await fetchPortal(token) };
  } catch (error) {
    if (error instanceof ApiRequestError) {
      if (error.status === 410) return { status: "expired" };
      if (error.status === 0 || error.status === 429) return { status: "error", message: errorText(error) };
    }
  }
  return { status: "invalid" };
}

export function Portal({ token, embedded = false }: Props) {
  const [resolution, setResolution] = useState<Resolution>(embedded ? MEMORY_READY : { status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (embedded) return;
    let current = true;
    setResolution({ status: "loading" });
    void resolveToken(token).then((result) => current && setResolution(result));
    return () => {
      current = false;
    };
  }, [token, embedded, attempt]);

  const profile = useOrgProfile();
  const organization = (resolution.status === "link" ? resolution.data.organization : null) || profile.tradeName || profile.legalName || PORTAL_DEMO.organization;
  const style = {
    "--portal-color": orgColorHex(profile.color),
    "--portal-on-color": ORG_TEXT_ON_COLOR,
  } as CSSProperties;

  const Shell = embedded ? "div" : "main";
  const mainRef = useRef<HTMLElement>(null);

  let body;
  if (resolution.status === "loading") {
    body = (
      <div className="portal-screen stack-4" role="status" aria-label={t("portal.loading")}>
        <Skeleton width="60%" height={32} />
        <Skeleton rows={3} height={20} />
        <Skeleton height={44} />
      </div>
    );
  } else if (resolution.status === "invalid") {
    body = (
      <div className="portal-screen stack-3">
        <h1 className="portal-title">{t("portal.invalid.title")}</h1>
        <p className="t-body ink-2">{t("portal.invalid.hint")}</p>
      </div>
    );
  } else if (resolution.status === "expired") {
    body = (
      <div className="portal-screen stack-3">
        <h1 className="portal-title">{t("portal.expired.title")}</h1>
        <p className="t-body ink-2">{t("portal.invalid.hint")}</p>
      </div>
    );
  } else if (resolution.status === "link") {
    body = <LinkPortal token={token} initial={resolution.data} />;
  } else if (resolution.status === "error") {
    body = (
      <div className="portal-screen stack-4">
        <p className="portal-error t-body" role="alert">
          {resolution.message}
        </p>
        <Button variant="primary" size="large" className="portal-action" onClick={() => setAttempt((value) => value + 1)}>
          {t("portal.retry")}
        </Button>
      </div>
    );
  } else {
    body = (
      <PortalCase
        token={token}
        mode={resolution.mode}
        contactName={resolution.contactName}
        snapshot={resolution.snapshot}
        organization={organization}
        orgLogo={profile.logo ?? undefined}
        embedded={embedded}
        mainRef={mainRef}
      />
    );
  }

  const shell = (
    <div className={embedded ? "portal portal--embedded" : "portal"} style={style}>
      <header className="portal-header">
        {profile.logo && <img className="portal-logo" src={profile.logo} alt={t("portal.header.logo", { org: organization })} />}
        <span className="portal-org">{organization}</span>
      </header>
      <Shell ref={mainRef as never} className="portal-main" tabIndex={-1}>
        {body}
      </Shell>
      <footer className="portal-footer t-micro">{resolution.status === "link" ? t("portal.link.footer") : t("portal.footer.demo")}</footer>
    </div>
  );

  return embedded ? (
    <div className="portal-phone">
      <div className="portal-phone-screen">{shell}</div>
    </div>
  ) : (
    shell
  );
}

type CaseProps = {
  token: string;
  mode: Mode;
  contactName: string | null;
  snapshot: SandboxState | null;
  organization: string;
  orgLogo?: string;
  embedded: boolean;
  mainRef: React.RefObject<HTMLElement>;
};

function snapshotPhotos(mode: Mode, snapshot: SandboxState | null): (PortalPhoto | null)[] {
  const photos: (PortalPhoto | null)[] = [null, null];
  if (mode.kind === "sandbox" && snapshot) {
    snapshot.photos.slice(0, 2).forEach((photo, index) => {
      photos[index] = { url: sandboxPhotoUrl(mode.id, photo.n), sha256: photo.sha256 };
    });
  }
  return photos;
}

function PortalCase({ token, mode, contactName, snapshot, organization, orgLogo, embedded, mainRef }: CaseProps) {
  const [photos, setPhotos] = useState<(PortalPhoto | null)[]>(() => snapshotPhotos(mode, snapshot));
  const [signed, setSigned] = useState<string | null>(null);
  const [acuse, setAcuse] = useState<SandboxAcuse | null>(snapshot?.acuse ?? null);
  const [screen, setScreen] = useState<Screen>(snapshot?.acuse ? "acuse" : "welcome");
  const [play, setPlay] = useState(0);
  const first = useRef(true);

  const done: Record<TaskKey, boolean> = useMemo(
    () => ({ identification: photos[0] !== null, address: photos[1] !== null, signature: signed !== null || acuse !== null }),
    [photos, signed, acuse],
  );

  const go = useCallback((next: Screen) => {
    setScreen(next);
    if (next === "acuse") setPlay((value) => value + 1);
  }, []);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    mainRef.current?.focus({ preventScroll: true });
    if (!embedded) window.scrollTo({ top: 0 });
  }, [screen, embedded, mainRef]);

  const submitPhoto = useCallback(
    async (slot: 0 | 1, file: File) => {
      const prepared = await preparePhoto(file);
      let photo: PortalPhoto;
      if (mode.kind === "sandbox") {
        const stored = await uploadSandboxPhoto(mode.id, prepared);
        photo = { url: sandboxPhotoUrl(mode.id, stored.n), sha256: stored.sha256 };
      } else {
        const bytes = await prepared.arrayBuffer();
        photo = { url: await readDataUrl(prepared), sha256: await sha256Bytes(bytes) };
      }
      setPhotos((current) => current.map((item, index) => (index === slot ? photo : item)));
    },
    [mode],
  );

  const sign = useCallback(
    async (signatureSha256: string) => {
      let issued: SandboxAcuse;
      if (mode.kind === "sandbox") {
        issued = await issueSandboxAcuse(mode.id, signatureSha256);
      } else {
        issued = await buildDemoAcuse(
          token || "demo",
          photos.flatMap((photo) => (photo ? [photo.sha256] : [])),
          signatureSha256,
          [t("portal.file.identification"), t("portal.file.address"), t("portal.file.signature")],
        );
      }
      setSigned(signatureSha256);
      setAcuse(issued);
      go("acuse");
    },
    [mode, token, photos, go],
  );

  const backToWelcome = useCallback(() => go("welcome"), [go]);

  const finished = TASKS.filter((task) => done[task]).length;
  const progress = (
    <div
      className="portal-progress"
      role="progressbar"
      aria-label={t("portal.progress", { done: finished, total: TASKS.length })}
      aria-valuemin={0}
      aria-valuemax={TASKS.length}
      aria-valuenow={finished}
    >
      {TASKS.map((task) => (
        <span key={task} className="portal-progress-segment" data-done={done[task] || undefined} />
      ))}
    </div>
  );

  let content;
  if (screen === "identification" || screen === "address") {
    const slot = screen === "identification" ? 0 : 1;
    content = (
      <PhotoScreen
        key={screen}
        task={screen}
        photo={photos[slot]}
        onSubmit={(file) => submitPhoto(slot, file)}
        onContinue={() => go(slot === 0 ? "address" : "signature")}
        onBack={backToWelcome}
      />
    );
  } else if (screen === "signature") {
    content = <SignatureScreen onSign={sign} onBack={backToWelcome} />;
  } else if (screen === "acuse" && acuse) {
    content = (
      <AcuseScreen
        acuse={acuse}
        organization={organization}
        orgLogo={orgLogo}
        request={PORTAL_DEMO.request}
        contactName={contactName}
        play={play}
      />
    );
  } else {
    content = (
      <WelcomeScreen
        organization={organization}
        request={PORTAL_DEMO.request}
        contactName={contactName}
        done={done}
        hasAcuse={acuse !== null}
        onStart={go}
        onViewAcuse={() => go("acuse")}
      />
    );
  }

  return (
    <>
      {screen !== "acuse" && progress}
      {content}
    </>
  );
}
