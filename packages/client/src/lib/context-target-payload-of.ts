export function payloadOf(element: HTMLElement): Record<string, string> {
  const payload: Record<string, string> = {};
  for (const attr of element.attributes) {
    if (attr.name.startsWith('data-ctx-') && attr.name !== 'data-ctx-type') {
      payload[attr.name.slice('data-ctx-'.length)] = attr.value;
    }
  }
  return payload;
}
