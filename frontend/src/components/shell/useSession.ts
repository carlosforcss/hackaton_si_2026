import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { logout } from "../../lib/auth";
import { getTheme, setTheme, type Theme } from "../../lib/theme";
import { clearCachedMe } from "../../lib/useMe";

/** Ends the session, drops cached data and returns to the home page. */
export function useLogout() {
  const client = useQueryClient();
  return useCallback(async () => {
    try {
      await logout();
    } finally {
      clearCachedMe();
      client.clear();
      window.location.assign("/");
    }
  }, [client]);
}

/** Theme preference with a setter that also applies it; reads storage after mount (prerender-safe). */
export function useThemePreference(): [Theme, (theme: Theme) => void] {
  const [theme, setCurrent] = useState<Theme>("system");
  useEffect(() => setCurrent(getTheme()), []);
  const update = useCallback((next: Theme) => {
    setTheme(next);
    setCurrent(next);
  }, []);
  return [theme, update];
}

/** True when the platform uses Cmd as the shortcut modifier. */
export function useIsMac(): boolean {
  const [mac, setMac] = useState(false);
  useEffect(() => setMac(/mac|iphone|ipad/i.test(navigator.platform)), []);
  return mac;
}
