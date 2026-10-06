// The user ID handed over by the portal, kept only in memory (D4, ADR-0022).
// The portal (locally the dev-shell) passes it as ?userId= in the iframe src. It is removed from
// the address right away, so it never shows up in the paths we report to the portal.

let userId: string | null = null;

// Call before the router is created, so the router never sees the parameter.
export function initUserIdFromUrl(): void {
  const url = new URL(window.location.href);
  userId = url.searchParams.get("userId") || null;
  if (url.searchParams.has("userId")) {
    url.searchParams.delete("userId");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  }
}

export function getUserId(): string | null {
  return userId;
}

export function setUserId(id: string | null): void {
  userId = id;
}
