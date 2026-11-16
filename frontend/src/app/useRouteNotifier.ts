import { useEffect } from "react";
import { useLocation } from "react-router";
import { isEmbedded } from "./session";

// Tells the portal (parent window) our current app path on every route change; the portal
// mirrors it in its address bar with replaceState (ADR-0022). The message goes only to
// VITE_PORTAL_ORIGIN, or locally to our own origin, where the dev-shell runs. In embed mode the
// parent is a System page, not the portal, so nothing is sent (ADR-0037).
export function useRouteNotifier(): void {
  const { pathname, search } = useLocation();
  useEffect(() => {
    if (isEmbedded()) return;
    const target = import.meta.env.VITE_PORTAL_ORIGIN || window.location.origin;
    window.parent.postMessage({ type: "reg:route", path: pathname + search }, target);
  }, [pathname, search]);
}
