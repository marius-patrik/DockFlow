/** Document-level UX gate hash (not cryptographic; stated in the plan). */
export function protectionGate(password: string): string {
  let hash = 5381;
  for (const ch of password) hash = ((hash * 33) ^ (ch.codePointAt(0) ?? 0)) >>> 0;
  return hash.toString(36);
}
