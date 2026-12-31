export function splitCamelot(code: string): { num: number; letter: 'A' | 'B' } {
  return { num: Number(code.slice(0, -1)), letter: code.slice(-1) as 'A' | 'B' };
}
