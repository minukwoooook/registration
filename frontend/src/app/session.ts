import { toAppPath } from "./basePath";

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

// Embed mode: a System page popup opened /embed/… straight in its iframe (S5-E, ADR-0037). It
// lasts as long as the page, like the user ID. The entry address is where a deleted
// Registration returns to.
let embedEntry: string | null = null;

// Call after initUserIdFromUrl, so the entry address holds no ?userId=. The entry is kept as an
// app path (no serving base, ADR-0045), because the router adds the base when it navigates there.
export function initEmbedFromUrl(): void {
  const pathname = toAppPath(window.location.pathname);
  embedEntry = pathname.startsWith("/embed/") ? pathname + window.location.search : null;
}

export function isEmbedded(): boolean {
  return embedEntry != null;
}

export function getEmbedEntry(): string | null {
  return embedEntry;
}

export function setEmbedEntry(entry: string | null): void {
  embedEntry = entry;
}
