/** Leading numeric value of a sort key ("12.5 kg" -> 12.5), else null. */
export function sortNumberValue(text: string): number | null {
  const match = /-?\d[\d\s.,]*/.exec(text.trim());
  if (!match) return null;
  // Accept both 1,234.5 and 1.234,5 / 1 234,5 groupings: the last
  // separator followed by 1-2 digits is the decimal separator.
  let raw = match[0].replace(/\s/g, '');
  const decimal = /[.,](\d{1,2})$/.exec(raw);
  if (decimal && raw.length > decimal[0].length) {
    raw = `${raw.slice(0, -decimal[0].length).replace(/[.,]/g, '')}.${decimal[1]}`;
  } else {
    raw = raw.replace(/,/g, '');
  }
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}
