import Inbox from "../Inbox";
import { Providers } from "../Providers";
import { AppShell } from "../shell/AppShell";

export default function PendientesPage() {
  return (
    <Providers>
      <AppShell width="list">
        <div className="legacy">
          <Inbox />
        </div>
      </AppShell>
    </Providers>
  );
}
