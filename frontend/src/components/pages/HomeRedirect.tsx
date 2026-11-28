import { useEffect } from "react";
import { t } from "../../i18n";
import { BRAND_NAME } from "../../lib/brand";
import { useMe } from "../../lib/useMe";
import { Providers } from "../Providers";
import { Button } from "../ui";

function Home() {
  const me = useMe();
  useEffect(() => {
    if (me.data) window.location.replace("/pendientes");
  }, [me.data]);
  return (
    <main className="home-placeholder">
      <p className="t-h1">{BRAND_NAME}</p>
      {me.data === null && (
        <Button variant="primary" href="/entrar">
          {t("shell.home.enter")}
        </Button>
      )}
    </main>
  );
}

/** Temporary home until the landing page is built: signed-in users go to Pendientes. */
export default function HomeRedirect() {
  return (
    <Providers>
      <Home />
    </Providers>
  );
}
