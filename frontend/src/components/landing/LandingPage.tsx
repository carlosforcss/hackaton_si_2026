import { t } from "../../i18n";
import { BRAND_NAME } from "../../lib/brand";
import { useMe } from "../../lib/useMe";
import { USE_CASES } from "../../mocks/useCases";
import { Providers } from "../Providers";
import { Portal } from "../portal/Portal";
import { Button } from "../ui";
import { ChainDemo } from "./ChainDemo";
import { HeroDemo } from "./HeroDemo";
import { Sandbox } from "./Sandbox";

const HOW_STEPS = [1, 2, 3] as const;
const SECURITY_ITEMS = [1, 2, 3, 4] as const;

/** Header and hero buttons: one "Ir a Pendientes" when there is a session, else Entrar and Solicitar acceso. */
function Header({ signedIn }: { signedIn: boolean }) {
  return (
    <header className="landing-header">
      <div className="landing-container landing-header__bar">
        <a className="landing-wordmark" href="/" aria-label={t("landing.home", { name: BRAND_NAME })}>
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
        <section className="landing-section landing-hero" aria-labelledby="hero-title">
          <div className="landing-container landing-hero__grid">
            <div className="landing-hero__copy stack-5">
              <h1 className="t-display" id="hero-title">
                {t("landing.hero.title")}
              </h1>
              <p className="t-body-lg ink-2">{t("landing.hero.subtitle")}</p>
              <div className="row-wrap">
                {signedIn ? (
                  <Button variant="primary" size="large" href="/pendientes">
                    {t("landing.header.pending")}
                  </Button>
                ) : (
                  <Button variant="primary" size="large" href="/crear-cuenta">
                    {t("landing.hero.primary")}
                  </Button>
                )}
                <Button variant="secondary" size="large" href="#expediente-ejemplo">
                  {t("landing.hero.secondary")}
                </Button>
              </div>
            </div>
            <HeroDemo />
          </div>
        </section>

        <Sandbox />

        <section className="landing-section" id="como-funciona" aria-labelledby="how-title">
          <div className="landing-container">
            <h2 className="t-h1" id="how-title">
              {t("landing.how.title")}
            </h2>
            <ol className="how-list">
              {HOW_STEPS.map((n) => (
                <li className="how-list__item" key={n}>
                  <span className="how-list__number num" aria-hidden="true">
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

        <section className="landing-section" id="tipos" aria-labelledby="cases-title">
          <div className="landing-container stack-5">
            <div className="stack-2">
              <h2 className="t-h1" id="cases-title">
                {t("landing.cases.title")}
              </h2>
              <p className="t-body ink-2">{t("landing.cases.intro")}</p>
            </div>
            <dl className="use-cases">
              {USE_CASES.map((useCase) => (
                <div className="use-cases__row" key={useCase.key}>
                  <dt className="t-h2">{useCase.name}</dt>
                  <dd>
                    <p className="t-small ink-2">{t("landing.cases.documents")}</p>
                    <ul className="use-cases__documents t-body">
                      {useCase.documents.map((doc) => (
                        <li key={doc.key}>{doc.label}</li>
                      ))}
                    </ul>
                  </dd>
                </div>
              ))}
            </dl>
            <p className="t-ui ink-2">{t("landing.cases.more")}</p>
          </div>
        </section>

        <section className="landing-section" id="trazabilidad" aria-labelledby="trace-title">
          <div className="landing-container landing-trace">
            <div className="stack-4">
              <h2 className="t-h1" id="trace-title">
                {t("landing.trace.title")}
              </h2>
              <p className="t-body ink-2">{t("landing.trace.body1")}</p>
              <p className="t-body ink-2">{t("landing.trace.body2")}</p>
            </div>
            <ChainDemo />
          </div>
        </section>

        <section className="landing-section" id="clientes" aria-labelledby="clients-title">
          <div className="landing-container landing-clients">
            <div className="stack-4">
              <h2 className="t-h1" id="clients-title">
                {t("landing.clients.title")}
              </h2>
              <p className="t-body ink-2">{t("landing.clients.body")}</p>
            </div>
            <div className="landing-clients__phone" role="group" aria-label={t("landing.clients.phoneLabel")}>
              <Portal token="demo" embedded />
            </div>
          </div>
        </section>

        <section className="landing-section" id="seguridad" aria-labelledby="security-title">
          <div className="landing-container stack-5">
            <h2 className="t-h1" id="security-title">
              {t("landing.security.title")}
            </h2>
            <dl className="security-list">
              {SECURITY_ITEMS.map((n) => (
                <div className="security-list__row" key={n}>
                  <dt className="t-h3">{t(`landing.security.${n}.title` as const)}</dt>
                  <dd className="t-body ink-2">{t(`landing.security.${n}.body` as const)}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="landing-section landing-cta" aria-labelledby="cta-title">
          <div className="landing-container stack-5">
            <h2 className="t-h1" id="cta-title">
              {t("landing.cta.title")}
            </h2>
            <p className="t-body-lg ink-2">{t("landing.cta.body")}</p>
            <div className="row-wrap">
              {signedIn ? (
                <Button variant="primary" size="large" href="/pendientes">
                  {t("landing.header.pending")}
                </Button>
              ) : (
                <>
                  <Button variant="primary" size="large" href="/crear-cuenta">
                    {t("landing.hero.primary")}
                  </Button>
                  <Button variant="secondary" size="large" href="/entrar">
                    {t("landing.header.enter")}
                  </Button>
                </>
              )}
            </div>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-container landing-footer__bar">
          <span className="landing-wordmark">{BRAND_NAME}</span>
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
