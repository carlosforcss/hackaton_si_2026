import { ArrowRight, Fingerprint, Link2, Smartphone } from "lucide-react";
import { t } from "../../i18n";
import { BRAND_NAME } from "../../lib/brand";
import { useMe } from "../../lib/useMe";
import { USE_CASES } from "../../mocks/useCases";
import { Providers } from "../Providers";
import { Portal } from "../portal/Portal";
import { Button, Icon } from "../ui";
import { ChainDemo } from "./ChainDemo";
import { Folio } from "./Folio";
import { HeroDemo } from "./HeroDemo";
import { Sandbox } from "./Sandbox";
import { Seal } from "./Seal";

const HOW_STEPS = [1, 2, 3] as const;
const SECURITY_ITEMS = [1, 2, 3, 4] as const;
const STRIP_ITEMS = [
  { key: 1, icon: Fingerprint },
  { key: 2, icon: Link2 },
  { key: 3, icon: Smartphone },
] as const;

/** The «quoted» phrase of the headline gets the highlighter stroke; the rest stays plain. */
function HeroTitle() {
  const parts = t("landing.hero.title").split(/(«[^»]+»)/);
  return (
    <>
      {parts.map((part, index) =>
        part.startsWith("«") ? (
          <span className="landing-display__mark" key={index}>
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </>
  );
}

/** Header and hero buttons: one "Ir a Pendientes" when there is a session, else Entrar and Solicitar acceso. */
function Header({ signedIn }: { signedIn: boolean }) {
  return (
    <header className="landing-header">
      <div className="landing-container landing-header__bar">
        <a className="landing-wordmark" href="/" aria-label={t("landing.home", { name: BRAND_NAME })}>
          <span className="landing-wordmark__mark" aria-hidden="true">
            {BRAND_NAME.charAt(0)}
          </span>
          {BRAND_NAME}
        </a>
        <nav className="landing-nav" aria-label={t("landing.nav.label")}>
          <a href="#como-funciona">{t("landing.nav.how")}</a>
          <a href="#trazabilidad">{t("landing.nav.trace")}</a>
          <a href="#seguridad">{t("landing.nav.security")}</a>
        </nav>
        <div className="landing-header__actions">
          {signedIn ? (
            <Button variant="primary" href="/pendientes">
              {t("landing.header.pending")}
            </Button>
          ) : (
            <>
              <Button variant="secondary" href="/entrar">
                {t("landing.header.enter")}
              </Button>
              <Button variant="primary" href="/crear-cuenta">
                {t("landing.header.request")}
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

function Landing() {
  const me = useMe();
  const signedIn = Boolean(me.data);

  return (
    <div className="landing">
      <a className="skip-link" href="#contenido">
        {t("landing.skip")}
      </a>
      <Header signedIn={signedIn} />

      <main id="contenido">
        <section className="landing-hero" aria-labelledby="hero-title">
          <div className="landing-container landing-hero__grid">
            <div className="landing-hero__copy">
              <Folio n={1} />
              <h1 className="landing-display" id="hero-title">
                <HeroTitle />
              </h1>
              <p className="landing-lede">{t("landing.hero.subtitle")}</p>
              <div className="row-wrap landing-hero__actions">
                {signedIn ? (
                  <Button variant="primary" size="large" href="/pendientes" icon={ArrowRight}>
                    {t("landing.header.pending")}
                  </Button>
                ) : (
                  <Button variant="primary" size="large" href="/crear-cuenta" icon={ArrowRight}>
                    {t("landing.hero.primary")}
                  </Button>
                )}
                <Button variant="secondary" size="large" href="#expediente-ejemplo">
                  {t("landing.hero.secondary")}
                </Button>
              </div>
              <Seal className="landing-hero__seal" size={132} />
            </div>
            <div className="hero-stage">
              <HeroDemo />
            </div>
          </div>
          <div className="landing-container">
            <ul className="landing-strip" aria-label={t("landing.strip.label")}>
              {STRIP_ITEMS.map(({ key, icon }) => (
                <li className="landing-strip__item" key={key}>
                  <Icon icon={icon} />
                  <span>{t(`landing.strip.${key}` as const)}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <Sandbox />

        <section className="landing-section" id="como-funciona" aria-labelledby="how-title">
          <div className="landing-container stack-6">
            <div className="landing-heading">
              <Folio n={3} />
              <h2 className="landing-h2" id="how-title">
                {t("landing.how.title")}
              </h2>
            </div>
            <ol className="how-steps">
              {HOW_STEPS.map((n) => (
                <li className="how-steps__item" key={n}>
                  <span className="how-steps__number num" aria-hidden="true">
                    {n}
                  </span>
                  <div className="stack-2">
                    <h3 className="t-h2">{t(`landing.how.${n}.title` as const)}</h3>
                    <p className="t-body ink-2">{t(`landing.how.${n}.body` as const)}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="landing-section landing-section--sunken" id="tipos" aria-labelledby="cases-title">
          <div className="landing-container landing-cases">
            <div className="landing-cases__intro stack-4">
              <Folio n={4} />
              <h2 className="landing-h2" id="cases-title">
                {t("landing.cases.title")}
              </h2>
              <p className="t-body-lg ink-2">{t("landing.cases.intro")}</p>
              <p className="t-ui ink-2">{t("landing.cases.more")}</p>
            </div>
            <div className="landing-cases__folders">
              {USE_CASES.map((useCase) => (
                <article className="case-folder" key={useCase.key}>
                  <h3 className="case-folder__tab t-h3">{useCase.name}</h3>
                  <div className="case-folder__sheet">
                    <p className="t-small ink-3">{t("landing.cases.documents")}</p>
                    <ul className="case-folder__documents t-body">
                      {useCase.documents.map((doc, index) => (
                        <li key={doc.key}>
                          <span>{doc.label}</span>
                          <span className="case-folder__leader" aria-hidden="true" />
                          <span className="case-folder__index mono num" aria-hidden="true">
                            {String(index + 1).padStart(2, "0")}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="landing-section landing-section--ledger" id="trazabilidad" aria-labelledby="trace-title">
          <div className="landing-container landing-trace">
            <div className="stack-4">
              <Folio n={5} />
              <h2 className="landing-h2" id="trace-title">
                {t("landing.trace.title")}
              </h2>
              <p className="t-body-lg ink-2">{t("landing.trace.body1")}</p>
              <p className="t-body ink-2">{t("landing.trace.body2")}</p>
            </div>
            <ChainDemo />
          </div>
        </section>

        <section className="landing-section" id="clientes" aria-labelledby="clients-title">
          <div className="landing-container landing-clients">
            <div className="stack-4">
              <Folio n={6} />
              <h2 className="landing-h2" id="clients-title">
                {t("landing.clients.title")}
              </h2>
              <p className="t-body-lg ink-2">{t("landing.clients.body")}</p>
            </div>
            <div className="landing-clients__stage">
              <div className="landing-clients__phone" role="group" aria-label={t("landing.clients.phoneLabel")}>
                <Portal token="demo" embedded />
              </div>
            </div>
          </div>
        </section>

        <section className="landing-section landing-section--sunken" id="seguridad" aria-labelledby="security-title">
          <div className="landing-container stack-6">
            <div className="landing-heading">
              <Folio n={7} />
              <h2 className="landing-h2" id="security-title">
                {t("landing.security.title")}
              </h2>
            </div>
            <ol className="clauses">
              {SECURITY_ITEMS.map((n) => (
                <li className="clauses__row" key={n}>
                  <p className="clauses__ordinal">{t(`landing.security.${n}.clause` as const)}</p>
                  <h3 className="t-h2">{t(`landing.security.${n}.title` as const)}</h3>
                  <p className="t-body ink-2">{t(`landing.security.${n}.body` as const)}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="landing-section landing-cta" aria-labelledby="cta-title">
          <div className="landing-container landing-cta__grid">
            <div className="stack-5">
              <Folio n={8} />
              <h2 className="landing-h2 landing-h2--xl" id="cta-title">
                {t("landing.cta.title")}
              </h2>
              <p className="landing-lede">{t("landing.cta.body")}</p>
              <div className="row-wrap">
                {signedIn ? (
                  <Button variant="primary" size="large" href="/pendientes" icon={ArrowRight}>
                    {t("landing.header.pending")}
                  </Button>
                ) : (
                  <>
                    <Button variant="primary" size="large" href="/crear-cuenta" icon={ArrowRight}>
                      {t("landing.hero.primary")}
                    </Button>
                    <Button variant="secondary" size="large" href="/entrar">
                      {t("landing.header.enter")}
                    </Button>
                  </>
                )}
              </div>
            </div>
            <Seal className="landing-cta__seal" size={240} />
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-container landing-footer__bar">
          <span className="landing-wordmark">
            <span className="landing-wordmark__mark" aria-hidden="true">
              {BRAND_NAME.charAt(0)}
            </span>
            {BRAND_NAME}
          </span>
          <p className="t-micro ink-3">{t("landing.footer.note")}</p>
        </div>
      </footer>
    </div>
  );
}

export default function LandingPage() {
  return (
    <Providers>
      <Landing />
    </Providers>
  );
}
