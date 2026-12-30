export function validateWatchAgent(text: string): string | null {
  const trimmed = text.trim().slice(0, 500);
  return trimmed ? trimmed : null;
}
