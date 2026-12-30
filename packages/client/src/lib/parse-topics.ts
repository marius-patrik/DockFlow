/** Parse a comma/space topic list into GitHub topic names. */
export function parseTopics(input: string): string[] {
  return [
    ...new Set(
      input
        .split(/[,\s]+/)
        .map((topic) => topic.trim().toLowerCase())
        .filter((topic) => /^[a-z0-9][a-z0-9-]{0,49}$/.test(topic)),
    ),
  ].slice(0, 20);
}
