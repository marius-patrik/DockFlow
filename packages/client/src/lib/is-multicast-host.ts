export function isMulticastHost(host: string): boolean {
  const clean = host.replace(/^\[|\]$/g, '').toLowerCase();
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(clean);
  if (v4) {
    const first = Number(v4[1]);
    return first >= 224 && first <= 239 && v4.slice(1).every((part) => Number(part) <= 255);
  }
  return clean.startsWith('ff') && clean.includes(':');
}
