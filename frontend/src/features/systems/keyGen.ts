// Key suggested from an Input label or a User Defined Section name (spec.md → Key 자동 생성).
const MAX = 30;

const cut = (s: string, n: number) => s.slice(0, n).replace(/_+$/, "");

/** "" when the name has no letters or digits: the user types the key. */
export function keyFromName(name: string, prefix: "in_" | "sec_", taken: Set<string>): string {
  return fromName(name.toLowerCase(), prefix, taken);
}

/** The System Code: the same rule in upper case (spec.md → System 정의). */
export function codeFromName(name: string, taken: Set<string>): string {
  return fromName(name.toUpperCase(), "SYS_", taken);
}

function fromName(cased: string, prefix: string, taken: Set<string>): string {
  let base = cased.replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  if (!base) return "";
  if (!/^[a-zA-Z]/.test(base)) base = prefix + base;
  let key = cut(base, MAX);
  for (let n = 2; taken.has(key); n++) key = `${cut(base, MAX - `_${n}`.length)}_${n}`;
  return key;
}
