// Flat catalog with dotted keys: `keyof typeof es` is a precise MessageKey union
// and backend error codes resolve as `errors.<code>`. One file per area under ./messages;
// later spreads win on duplicate keys. Mock fixture data is NOT copy: it lives in src/mocks.
import { BRAND_NAME } from "../lib/brand";
import { agent } from "./messages/agent";
import { auth } from "./messages/auth";
import { caseDetail } from "./messages/caseDetail";
import { console as consoleMessages } from "./messages/console";
import { core } from "./messages/core";
import { designer } from "./messages/designer";
import { domain } from "./messages/domain";
import { landing } from "./messages/landing";
import { moments } from "./messages/moments";
import { onboarding } from "./messages/onboarding";
import { portal } from "./messages/portal";
import { resources } from "./messages/resources";
import { shell } from "./messages/shell";
import { system } from "./messages/system";
import { ui } from "./messages/ui";

export const es = {
  ...core,
  ...ui,
  ...shell,
  ...domain,
  ...moments,
  ...system,
  ...landing,
  ...auth,
  ...onboarding,
  ...resources,
  ...designer,
  ...consoleMessages,
  ...caseDetail,
  ...portal,
  ...agent,
  "app.name": BRAND_NAME,
} as const;
