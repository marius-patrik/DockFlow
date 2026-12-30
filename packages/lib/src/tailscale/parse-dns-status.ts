export interface TailscaleDnsStatus {
  magicDns: boolean | null;
  resolvers: string[];
  splitDns: Array<{ domain: string; resolvers: string[] }>;
  raw: string;
}

/**
 * Parse `tailscale dns status` text (no --json upstream). Tolerant:
 * recognises the MagicDNS line, resolver addresses and split-DNS
 * domain lines; anything else stays in `raw` for plain display.
 */
export function parseDnsStatus(text: string): TailscaleDnsStatus {
  const raw = text.trim();
  const resolvers: string[] = [];
  const splitDns: TailscaleDnsStatus['splitDns'] = [];
  let magicDns: boolean | null = null;
  let section: 'resolvers' | 'split' | null = null;
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    const lower = trimmed.toLowerCase();
    if (lower.includes('magicdns')) {
      if (lower.includes('enabled') || lower.includes(': true')) magicDns = true;
      else if (lower.includes('disabled') || lower.includes(': false')) magicDns = false;
    }
    if (/^resolvers?:/i.test(trimmed)) {
      section = 'resolvers';
      const rest = trimmed.replace(/^resolvers?:/i, '').trim();
      if (rest) resolvers.push(...rest.split(/[\s,]+/).filter(Boolean));
      continue;
    }
    if (/split dns/i.test(trimmed)) {
      section = 'split';
      continue;
    }
    if (!trimmed) continue;
    if (section === 'resolvers' && /^[0-9a-fA-F.:]+$/.test(trimmed)) {
      resolvers.push(trimmed);
    } else if (section === 'split') {
      const match = trimmed.match(/^([\w.-]+)\s*(?:->|:)\s*(.+)$/);
      if (match) {
        splitDns.push({
          domain: match[1] ?? '',
          resolvers: (match[2] ?? '').split(/[\s,]+/).filter(Boolean),
        });
      }
    }
  }
  return { magicDns, resolvers: [...new Set(resolvers)], splitDns, raw: raw.slice(0, 4000) };
}
