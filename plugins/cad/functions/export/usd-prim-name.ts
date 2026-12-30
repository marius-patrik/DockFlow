export function usdPrimName(name: string, used: Set<string>): string {
  const base = name.replace(/[^\w]+/g, '_').replace(/^(\d)/, '_$1') || 'Body';
  let candidate = base;
  let suffix = 2;
  while (used.has(candidate)) candidate = `${base}_${suffix++}`;
  used.add(candidate);
  return candidate;
}
