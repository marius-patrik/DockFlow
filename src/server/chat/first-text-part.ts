/** First text part of a UIMessage parts array, for auto-titling. */
export function firstTextPart(parts: unknown): string {
  if (!Array.isArray(parts)) return '';
  for (const part of parts) {
    if (
      part &&
      typeof part === 'object' &&
      (part as { type?: unknown }).type === 'text' &&
      typeof (part as { text?: unknown }).text === 'string'
    ) {
      return ((part as { text: string }).text ?? '').trim();
    }
  }
  return '';
}
