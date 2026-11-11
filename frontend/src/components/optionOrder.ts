/** Values in the static option order; any not in the options keep their order at the end
 * (spec.md → 다중 선택 값의 순서). */
export function inOptionOrder(values: string[], options: { value: string }[]): string[] {
  const listed = options.map((o) => o.value).filter((v) => values.includes(v));
  return [...listed, ...values.filter((v) => !listed.includes(v))];
}
