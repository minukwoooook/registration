// Where [Project System 현황으로] goes: the last S1 address, with its filters, sort and scroll in the query
// (architecture.md → 목록 상태는 URL에 보관하고 화면 안의 링크로 복원). Kept per tab; without
// storage the link opens the plain list.
const KEY = "reg:overview";

export function rememberOverview(url: string) {
  if (!url.startsWith("/overview")) return;
  try {
    sessionStorage.setItem(KEY, url);
  } catch {
    // storage blocked: the link falls back to the plain list
  }
}

export function overviewUrl(): string {
  try {
    return sessionStorage.getItem(KEY) ?? "/overview";
  } catch {
    return "/overview";
  }
}
