/** Teleprompter lines: notes split into readable chunks. */
export function teleprompterLines(notes: string): string[] {
  return notes
    .split(/\n+/)
    .flatMap((line) => line.split(/(?<=[.!?])\s+/))
    .map((s) => s.trim())
    .filter(Boolean);
}
