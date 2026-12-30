/** Sequential position numbers 1..N in file order (2026-12-28). */
export function renumberPlanText(text: string): string {
  let next = 1;
  return text
    .split('\n')
    .map((line) => (/^\| \d+\.\s/.test(line) ? line.replace(/^\| \d+\./, `| ${next++}.`) : line))
    .join('\n');
}
