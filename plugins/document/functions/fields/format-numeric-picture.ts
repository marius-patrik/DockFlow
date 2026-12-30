export function formatNumericPicture(value: number, picture: string): string {
  const sections = picture.split(';');
  const section =
    value < 0 && sections[1]
      ? sections[1]
      : value === 0 && sections[2]
        ? sections[2]
        : (sections[0] ?? '0');
  if (!/[#0]/.test(section)) return section;
  const percent = section.includes('%');
  const scaled = percent ? value * 100 : value;
  const decimals = section.includes('.') ? (section.split('.')[1]?.match(/[#0]/g)?.length ?? 0) : 0;
  const grouping = section.includes(',');
  const fixed = Math.abs(scaled).toFixed(decimals);
  const [intPart = '0', fracPart] = fixed.split('.');
  const grouped = grouping ? intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : intPart;
  const number = fracPart !== undefined ? `${grouped}.${fracPart}` : grouped;
  const unquote = (text: string) => text.replace(/"([^"]*)"/g, '$1');
  const prefix = unquote(section.match(/^[^#0.,%]*/)?.[0] ?? '');
  const suffix = unquote(section.match(/[^#0.,%]*$/)?.[0] ?? '');
  const sign = value < 0 && !sections[1] ? '-' : '';
  return `${sign}${prefix}${number}${percent ? '%' : ''}${suffix}`;
}
