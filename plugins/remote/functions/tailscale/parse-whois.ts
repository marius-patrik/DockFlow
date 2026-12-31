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
