// The user ID handed over by the portal, kept only in memory (D4).
// Locally the dev-shell passes it as ?userId= in the iframe src. When the portal's handoff is
// settled, only initUserIdFromUrl changes.

let userId: string | null = null;

export function initUserIdFromUrl(search: string): void {
  userId = new URLSearchParams(search).get("userId") || null;
}

export function getUserId(): string | null {
  return userId;
}

export function setUserId(id: string | null): void {
  userId = id;
}
