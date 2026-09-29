import { useEffect } from "react";
import { useLocation } from "react-router";

// Tells the portal (parent window) our current path on every route change.
// Whether the portal reflects it in its address bar is still open (docs/README.md → 미결 사항).
// The portal origin is unknown, so the target origin is "*"; the message carries only the path.
export function useRouteNotifier(): void {
  const { pathname, search } = useLocation();
  useEffect(() => {
    window.parent.postMessage({ type: "reg:route", path: pathname + search }, "*");
  }, [pathname, search]);
}
