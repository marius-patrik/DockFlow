/** Menu label for a setting key when the schema (and its real label) is
 * not loaded: `general.hiddenStatusItems` -> "Hidden status items". */
export function humaniseSettingKey(fieldKey: string): string {
  const leaf = fieldKey.split('.').at(-1) ?? fieldKey;
  const words = leaf
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .toLowerCase()
    .trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : fieldKey;
}
