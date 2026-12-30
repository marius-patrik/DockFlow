export function hexFromArgb(value: string | undefined): string | undefined {
  if (!value || !/^[0-9a-fA-F]{8}$/.test(value)) return undefined;
  return `#${value.slice(2).toLowerCase()}`;
}
