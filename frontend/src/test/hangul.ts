// P9zze (ADR-0040): PM screens show no Korean of their own. Data stays as it is (Project names,
// System names, ADMIN-defined labels), so a test names the data it rendered and this removes it.
const HANGUL = /[가-힣]+/g;
const ATTRS = ["aria-label", "title", "placeholder", "alt"];

/** The Hangul left in the page's text and accessible names once `data` is taken out. */
export function hangulIn(root: HTMLElement, data: string[] = []): string[] {
  const strip = (s: string) => data.reduce((acc, d) => acc.split(d).join(" "), s);
  const found = new Set<string>();
  const scan = (s: string, where: string) => {
    for (const m of strip(s).match(HANGUL) ?? []) found.add(`${where}: ${m}`);
  };
  scan(root.textContent ?? "", "text");
  for (const el of root.querySelectorAll<HTMLElement>("*")) {
    for (const a of ATTRS) {
      const v = el.getAttribute(a);
      if (v) scan(v, a);
    }
  }
  return [...found];
}
