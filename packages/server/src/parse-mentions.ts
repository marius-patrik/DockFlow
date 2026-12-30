export function parseMentions(text: string): string[] {
  // A mention starts at a word boundary that is not part of an email
  // address (foo@bar.com is not a mention of bar.com), and trailing
  // sentence punctuation is not part of the name (@alex. -> alex).
  const pattern = /(?:^|[^\w.+-])@([\w]+(?:[.+_-][\w]+)*(?:@[\w-]+(?:\.[\w-]+)+)?)/g;
  return [...new Set([...text.matchAll(pattern)].flatMap((m) => (m[1] ? [m[1]] : [])))];
}
