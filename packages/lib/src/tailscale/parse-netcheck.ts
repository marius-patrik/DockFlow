/** Parse `tailscale netcheck` text into structured diagnostics. */

export interface NetcheckReport {
  udp: boolean | null;
  ipv4: boolean | null;
  ipv6: boolean | null;
  mappingVariesByDestIp: boolean | null;
  portMapping: string | null;
  captivePortal: boolean | null;
  nearestDerp: string | null;
  derpLatencyMs: Array<{ region: string; latencyMs: number }>;
  raw: string;
}

function yesNo(line: string): boolean | null {
  if (/:\s*true\b/i.test(line)) return true;
  if (/:\s*false\b/i.test(line)) return false;
  return null;
}

export function parseNetcheck(raw: string): NetcheckReport {
  const report: NetcheckReport = {
    udp: null,
    ipv4: null,
    ipv6: null,
    mappingVariesByDestIp: null,
    portMapping: null,
    captivePortal: null,
    nearestDerp: null,
    derpLatencyMs: [],
    raw: raw.trim(),
  };
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (/^UDP:/i.test(trimmed)) report.udp = yesNo(trimmed);
    else if (/^IPv4:/i.test(trimmed)) report.ipv4 = !/no\b/i.test(trimmed.split(':')[1] ?? '');
    else if (/^IPv6:/i.test(trimmed)) report.ipv6 = !/no\b/i.test(trimmed.split(':')[1] ?? '');
    else if (/^MappingVariesByDestIP:/i.test(trimmed))
      report.mappingVariesByDestIp = yesNo(trimmed);
    else if (/^PortMapping:/i.test(trimmed))
      report.portMapping = trimmed.split(':').slice(1).join(':').trim() || null;
    else if (/^CaptivePortal:/i.test(trimmed)) report.captivePortal = yesNo(trimmed);
    else if (/^Nearest DERP:/i.test(trimmed))
      report.nearestDerp = trimmed.split(':').slice(1).join(':').trim() || null;
    else {
      const derp = trimmed.match(/^-?\s*([a-z]{3})\s*:\s*([\d.]+)\s*ms/i);
      if (derp) report.derpLatencyMs.push({ region: derp[1] ?? '', latencyMs: Number(derp[2]) });
    }
  }
  report.derpLatencyMs.sort((a, b) => a.latencyMs - b.latencyMs);
  return report;
}
