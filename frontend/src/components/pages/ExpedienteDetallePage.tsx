import CaseDetail from "../case/CaseDetail";
import { Providers } from "../Providers";
import { AppShell } from "../shell/AppShell";

export default function ExpedienteDetallePage() {
  return (
    <Providers>
      <AppShell width="list">
        <div className="legacy">
          <CaseDetail />
        </div>
      </AppShell>
    </Providers>
  );
}
