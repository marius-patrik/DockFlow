export function parseLastRun(runsMarkdown: string): { total: number } | null {
  const matches = [...runsMarkdown.matchAll(/<!-- golden-eval (\{.*?\}) -->/g)];
  if (!matches.length) return null;
  try {
    const parsed = JSON.parse(matches[matches.length - 1]![1]!);
    return typeof parsed.total === 'number' ? { total: parsed.total } : null;
  } catch {
    return null;
  }
}
