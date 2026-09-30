// Local-only stand-in for the company portal: pick a user, load the app in an iframe with
// ?userId= (D4), and show the path the app reports via postMessage.

// Mirrors db/dev/seed/001_users.sql.
const USERS = [
  { id: "pm01", label: "pm01 · 김하늘 (PM, SoC개발팀)" },
  { id: "pm02", label: "pm02 · 이준서 (PM, 검증팀)" },
  { id: "adm01", label: "adm01 · 박서연 (ADMIN, 설계시스템팀)" },
  { id: "adm02", label: "adm02 · 최민재 (ADMIN, 설계인프라팀)" },
];

const select = document.getElementById("user") as HTMLSelectElement;
const frame = document.getElementById("app") as HTMLIFrameElement;
const route = document.getElementById("route") as HTMLElement;

const params = new URLSearchParams(window.location.search);
const initialUser = params.get("user") ?? USERS[0].id;
const initialPath = params.get("path") ?? "/overview";

for (const u of USERS) select.add(new Option(u.label, u.id, false, u.id === initialUser));

function load(userId: string, path: string) {
  const url = new URL(path, window.location.origin);
  url.searchParams.set("userId", userId);
  frame.src = url.pathname + url.search;
}

select.addEventListener("change", () => load(select.value, "/overview"));

window.addEventListener("message", (e) => {
  if (e.origin === window.location.origin && e.data?.type === "reg:route") {
    route.textContent = e.data.path;
    // Keep the app's route in our own URL, so reloading the shell returns to the same screen
    // (what the portal is assumed to do; docs/README.md → 미결 사항).
    const url = new URL(e.data.path, window.location.origin);
    url.searchParams.delete("userId");
    const shell = new URLSearchParams({ user: select.value, path: url.pathname + url.search });
    history.replaceState(null, "", `?${shell}`);
  }
});

load(initialUser, initialPath);
