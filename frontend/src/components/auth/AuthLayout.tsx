import { useId, type ReactNode } from "react";
import { t } from "../../i18n";
import { BRAND_NAME } from "../../lib/brand";

type Props = { title: string; description?: string; children: ReactNode };

/** Centered 400 px column: wordmark, bordered card, legal footer. Pages wrap it in <Providers> when they need queries. */
export function AuthLayout({ title, description, children }: Props) {
  const headingId = useId();
  return (
    <main className="auth-page">
      <div className="auth-column">
        <a className="auth-wordmark" href="/">
          {BRAND_NAME}
        </a>
        <section className="auth-card" aria-labelledby={headingId}>
          <header className="auth-card-head">
            <h1 id={headingId} className="t-h2">
              {title}
            </h1>
            {description && <p className="t-body ink-2">{description}</p>}
          </header>
          {children}
        </section>
        <footer className="auth-footer" aria-label={t("auth.footer")}>
          <a href="#">{t("auth.privacy")}</a>
          <a href="#">{t("auth.terms")}</a>
        </footer>
      </div>
    </main>
  );
}
