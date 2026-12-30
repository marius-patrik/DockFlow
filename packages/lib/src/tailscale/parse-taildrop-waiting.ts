/** Parse `tailscale file get --wait=false --verbose` / waiting list text. */
export interface TaildropFile {
  name: string;
  size: number | null;
  from: string | null;
}
export function parseTaildropWaiting(raw: string): TaildropFile[] {
  const files: TaildropFile[] = [];
  for (const line of raw.split('\n')) {
    const m = line.trim().match(/^(.+?)(?:\s+\((\d+)\s*bytes?\))?(?:\s+from\s+(.+))?$/i);
    if (m && m[1] && !/no files|waiting/i.test(m[1]))
      files.push({ name: m[1], size: m[2] ? Number(m[2]) : null, from: m[3] ?? null });
  }
  return files;
}
