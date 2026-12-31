/** Harmonic-mixing compatibility: same code, +/-1 same letter, or relative major/minor. */
export function camelotCompatible(a: string, b: string): boolean {
  const parse = (code: string) => {
    const match = code.match(/^(\d{1,2})([AB])$/);
    return match ? { num: Number(match[1]), letter: match[2] } : null;
  };
  const left = parse(a);
  const right = parse(b);
  if (!left || !right) return false;
  if (left.num === right.num) return true;
  if (left.letter !== right.letter) return false;
  const diff = Math.abs(left.num - right.num);
  return diff === 1 || diff === 11;
}
