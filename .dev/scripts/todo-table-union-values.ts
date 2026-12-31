export function unionValues(values: string[], sep = '; '): string {
  const out: string[] = [];
  for (const v of values) {
    if (!v || v === '—' || out.some((o) => o === v || o.includes(v))) continue;
    for (let i = out.length - 1; i >= 0; i--) if (v.includes(out[i]!)) out.splice(i, 1);
    out.push(v);
  }
  return out.length ? out.join(sep) : '—';
}
