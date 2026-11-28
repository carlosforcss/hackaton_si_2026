import { useEffect, useState } from "react";
import { pathSegment } from "../../lib/route";
import { Providers } from "../Providers";
import { AppShell } from "../shell/AppShell";
import { Designer } from "./Designer";

/** `/flujos/<versionId>`: nginx serves this shell for every UUID; the id is read after hydration. */
export function DesignerPage() {
  const [versionId, setVersionId] = useState<string>();
  useEffect(() => setVersionId(pathSegment(1)), []);
  return (
    <Providers>
      <AppShell width="full">
        <Designer versionId={versionId} />
      </AppShell>
    </Providers>
  );
}
