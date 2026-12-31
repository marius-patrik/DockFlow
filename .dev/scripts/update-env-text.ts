/**
 * Set KEY=value lines in env-file text, preserving everything else.
 * Duplicate KEY lines collapse to the first position: a stale second
 * DATABASE_URL/DATABASE_RLS_ENFORCEMENT line must not override the
 * enforcement flip depending on the loader's duplicate handling.
 */
export function updateEnvText(text: string, updates: Record<string, string>): string {
  let out = text;
  for (const [key, value] of Object.entries(updates)) {
    if (!/^[A-Z_][A-Z0-9_]*$/.test(key)) throw new Error(`invalid env key: ${key}`);
    if (/[\r\n]/.test(value)) throw new Error(`env value for ${key} must be a single line`);
    const line = `${key}=${/[\s#"]/.test(value) ? JSON.stringify(value) : value}`;
    let replaced = false;
    const lines = out.split('\n').filter((existing) => {
      if (!existing.startsWith(`${key}=`)) return true;
      if (replaced) return false;
      replaced = true;
      return true;
    });
    out = replaced
      ? lines.map((existing) => (existing.startsWith(`${key}=`) ? line : existing)).join('\n')
      : `${out.replace(/\n?$/, '\n')}${line}\n`;
  }
  return out;
}
