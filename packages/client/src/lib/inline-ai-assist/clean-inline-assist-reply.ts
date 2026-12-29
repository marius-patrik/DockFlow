/** Strip a wrapping code fence or quotes a model may add anyway. */
export function cleanInlineAssistReply(reply: string): string {
  let cleaned = reply.trim();
  const fence = /^```[a-z]*\n([\s\S]*?)\n?```$/.exec(cleaned);
  if (fence?.[1]) cleaned = fence[1].trim();
  if (
    cleaned.length >= 2 &&
    ((cleaned.startsWith('"') && cleaned.endsWith('"')) ||
      (cleaned.startsWith('“') && cleaned.endsWith('”')))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  return cleaned;
}
