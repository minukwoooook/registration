// Local-only stand-in for the company portal, working the way the portal does (ADR-0022):
// /dev-shell/reg/<app path>?<query> loads <app path>?<query>&userId=<user> in the iframe, and the
// path the app reports via postMessage goes back into our address with replaceState.
// The user stands in for the portal's SSO login: kept in sessionStorage, picked in the header, or
// set once with ?devUser= (stripped from both addresses).

// Mirrors db/dev/seed/001_users.sql.
const USERS = [
  { id: "pm01", label: "pm01 · 김하늘 (PM, SoC개발팀)" },
  { id: "pm02", label: "pm02 · 이준서 (PM, 검증팀)" },
  { id: "adm01", label: "adm01 · 박서연 (ADMIN, 설계시스템팀)" },
  { id: "adm02", label: "adm02 · 최민재 (ADMIN, 설계인프라팀)" },
];
const PREFIX = "/dev-shell/reg";
const USER_KEY = "dev-shell:user";

const select = document.getElementById("user") as HTMLSelectElement;
const frame = document.getElementById("app") as HTMLIFrameElement;
const route = document.getElementById("route") as HTMLElement;

const here = new URL(window.location.href);
const devUser = here.searchParams.get("devUser");
if (devUser) sessionStorage.setItem(USER_KEY, devUser);
here.searchParams.delete("devUser");
const user = sessionStorage.getItem(USER_KEY) ?? USERS[0].id;

for (const u of USERS) select.add(new Option(u.label, u.id, false, u.id === user));

function load(appPath: string) {
  history.replaceState(null, "", PREFIX + appPath);
  // Like the portal: drop any userId that came in with the address, then add ours.
  const url = new URL(appPath, window.location.origin);
  url.searchParams.delete("userId");
  url.searchParams.set("userId", select.value);
  frame.src = url.pathname + url.search;
}

select.addEventListener("change", () => {
  sessionStorage.setItem(USER_KEY, select.value);
  load("/overview");
});

window.addEventListener("message", (e) => {
  if (e.origin === window.location.origin && e.data?.type === "reg:route") {
    route.textContent = e.data.path;
    history.replaceState(null, "", PREFIX + e.data.path);
  }
});

const rest = here.pathname.startsWith(PREFIX) ? here.pathname.slice(PREFIX.length) : "";
load((rest || "/overview") + here.search);
