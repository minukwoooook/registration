import { useEffect } from "react";
import { useLocation } from "react-router";

// Tells the portal (parent window) our current app path on every route change; the portal
// mirrors it in its address bar with replaceState (ADR-0022). The message goes only to
// VITE_PORTAL_ORIGIN, or locally to our own origin, where the dev-shell runs.
export function useRouteNotifier(): void {
  const { pathname, search } = useLocation();
  useEffect(() => {
    const target = import.meta.env.VITE_PORTAL_ORIGIN || window.location.origin;
    window.parent.postMessage({ type: "reg:route", path: pathname + search }, target);
  }, [pathname, search]);
}
