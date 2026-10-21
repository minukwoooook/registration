// Whether a name, read aloud in Korean, ends in a final consonant (받침). Hangul says it exactly;
// a Latin name is a guess: an acronym is read letter by letter (엠, 엘, 엔, 알 end in one), a word
// by its last letters (l, m, n, r, ng do). Digits are read as Sino-Korean numbers.
function hasBatchim(name: string): boolean {
  const s = name.trim();
  const c = s.at(-1) ?? "";
  const code = c.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0;
  if (/[0-9]/.test(c)) return "013678".includes(c); // 영 일 삼 육 칠 팔
  if (/[A-Z]/.test(c)) return "LMNR".includes(c);
  if (/[a-z]/.test(c)) return "lmnr".includes(c) || s.toLowerCase().endsWith("ng");
  return false;
}

/** `name` with the particle that fits it: josa("POM", "이/가") → "POM이", josa("Jira", "은/는")
 * → "Jira는". */
export function josa(name: string, pair: "이/가" | "은/는" | "을/를"): string {
  const [after, plain] = pair.split("/");
  return name + (hasBatchim(name) ? after : plain);
}
