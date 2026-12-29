/** Parse `tailscale whois --json <ip>` into a peer identity summary. */
export interface WhoisReport {
  nodeName: string | null;
  dnsName: string | null;
  os: string | null;
  user: string | null;
  tags: string[];
  addresses: string[];
  raw: string;
}
function str(v: unknown): string | null {
  return typeof v === 'string' && v ? v : null;
}
export function parseWhois(raw: string): WhoisReport {
  let data: Record<string, any> = {};
  try {
    data = JSON.parse(raw);
  } catch {
    /* text fallback below */
  }
  const node = data.Node ?? {};
  const profile = data.UserProfile ?? {};
  return {
    nodeName: str(node.Name) ?? str(node.Hostinfo?.Hostname),
    dnsName: str(node.Name),
    os: str(node.Hostinfo?.OS),
    user: str(profile.LoginName) ?? str(profile.DisplayName),
    tags: Array.isArray(node.Tags) ? node.Tags.filter((t: unknown) => typeof t === 'string') : [],
    addresses: Array.isArray(node.Addresses)
      ? node.Addresses.filter((a: unknown) => typeof a === 'string')
      : [],
    raw: raw.trim().slice(0, 4000),
  };
}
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
