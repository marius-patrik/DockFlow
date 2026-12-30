import { CONDITIONAL_SELECTED_PAINT, type HighlightFinding } from './highlight-surfaces';

export function scanSource(file: string, text: string): HighlightFinding[] {
  const findings: HighlightFinding[] = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = (lines[i] ?? '').replace(
      /(?:hover|focus|focus-visible|active):bg-(?:accent|muted)/g,
      '',
    );
    if (CONDITIONAL_SELECTED_PAINT.test(line)) {
      findings.push({ file, line: i + 1, snippet: (lines[i] ?? '').trim().slice(0, 120) });
    }
  }
  return findings;
}
