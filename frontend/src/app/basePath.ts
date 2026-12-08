// Where the app is served from: Vite's `base`, fixed at build time from VITE_BASE_PATH (ADR-0045).
// "/" locally and in dev, "/registration/" in the company prod image, where the ingress removes
// it before our server. Every path inside the app (routes, reg:route, the embed entry) is an app
// path without the base; code that reads window.location or builds a fetch URL comes through here.

const base = (): string => import.meta.env.BASE_URL;

/** The router's basename: the base without its trailing slash ("/" at the root). */
export function routerBasename(): string {
  return base() === "/" ? "/" : base().replace(/\/$/, "");
}

/** The app path of an address path: the base removed. Paths outside the base are left as they are. */
export function toAppPath(pathname: string): string {
  const b = base();
  if (b === "/") return pathname;
  if (pathname === b.slice(0, -1)) return "/";
  return pathname.startsWith(b) ? pathname.slice(b.length - 1) : pathname;
}

/** An address path under the base, for a path that starts with "/". */
export function withBase(path: string): string {
  return base().replace(/\/$/, "") + path;
}
