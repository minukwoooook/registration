import { useCallback, useMemo, useSyncExternalStore } from "react";

/** S8's settings move into a Drawer at the iframe width, not the outer portal's width. */
export function useCompactEditor() {
  const media = useMemo(() => window.matchMedia("(max-width: 850px)"), []);
  const subscribe = useCallback(
    (notify: () => void) => {
      media.addEventListener("change", notify);
      return () => media.removeEventListener("change", notify);
    },
    [media],
  );
  return useSyncExternalStore(subscribe, () => media.matches);
}
