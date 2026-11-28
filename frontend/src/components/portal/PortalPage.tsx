import { useEffect, useState } from "react";
import { pathSegment } from "../../lib/route";
import { Portal } from "./Portal";

/** `/p/:token`: reads the token from the URL after hydration (the shell page is prerendered once for every token). */
export default function PortalPage() {
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => setToken(pathSegment(1) ?? ""), []);
  return token === null ? <div className="portal portal--pending" aria-busy="true" /> : <Portal token={decodeURIComponent(token)} />;
}
