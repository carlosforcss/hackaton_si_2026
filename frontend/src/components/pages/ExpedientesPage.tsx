import CaseList from "../CaseList";
import { Providers } from "../Providers";
import { AppShell } from "../shell/AppShell";

export default function ExpedientesPage() {
  return (
    <Providers>
      <AppShell width="list">
        <div className="legacy">
          <CaseList />
        </div>
      </AppShell>
    </Providers>
  );
}
