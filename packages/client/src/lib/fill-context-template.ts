/** Fill {path}/{name}/… templates from the clicked target's payload. */
export function fillContextTemplate(
  value: string,
  payload: Record<string, string>,
  label?: string | undefined,
): string {
  return value.replace(/\{([a-zA-Z-]+)\}/g, (match, key: string) => {
    if (key === 'label') return label ?? match;
    return payload[key] ?? match;
  });
}
