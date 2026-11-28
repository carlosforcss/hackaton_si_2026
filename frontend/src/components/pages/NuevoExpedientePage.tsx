import NewCaseForm from "../NewCaseForm";
import { Providers } from "../Providers";
import { AppShell } from "../shell/AppShell";

export default function NuevoExpedientePage() {
  return (
    <Providers>
      <AppShell width="form">
        <div className="legacy">
          <NewCaseForm />
        </div>
      </AppShell>
    </Providers>
  );
}
