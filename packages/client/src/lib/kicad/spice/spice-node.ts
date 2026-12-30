export function spiceNode(name: string): string {
  const trimmed = name.trim();
  if (/^(gnd|ground|0|earth)$/i.test(trimmed)) return '0';
  const cleaned = trimmed.replace(/[^A-Za-z0-9_]/g, '_').replace(/^(\d)/, 'n$1');
  return cleaned || '0';
}
