// The dev-shell address for an app path, opened as the given user (ADR-0022): the shell mirrors
// the portal's /common/v3/reg/<app path> as /dev-shell/reg/<app path>.
export function shell(user: string, path = "/overview"): string {
  const url = new URL(path, "http://x");
  url.searchParams.set("devUser", user);
  return `/dev-shell/reg${url.pathname}${url.search}`;
}
