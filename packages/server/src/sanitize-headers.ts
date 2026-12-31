import { ALLOWED_HEADERS } from './video-network';

export function sanitizeHeaders(input: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(input)) {
    const name = key.toLowerCase();
    if (!ALLOWED_HEADERS.has(name)) continue;
    if (/[\r\n]/.test(value)) continue;
    out[name] = value;
  }
  return out;
}
