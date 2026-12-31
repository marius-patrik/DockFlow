/** Excel header repair: blank → ColumnN, duplicates suffixed 2, 3… */
export function repairHeaders(raw: string[]): string[] {
  const seen = new Set<string>();
  return raw.map((value, index) => {
    let name = value.trim() || `Column${index + 1}`;
    if (seen.has(name.toLowerCase())) {
      let n = 2;
      while (seen.has(`${name}${n}`.toLowerCase())) n++;
      name = `${name}${n}`;
    }
    seen.add(name.toLowerCase());
    return name;
  });
}
