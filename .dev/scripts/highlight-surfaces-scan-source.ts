import {
  CONDITIONAL_SELECTED_PAINT as CONDITIONAL_BG_ACCENT,
  type HighlightFinding,
} from './highlight-surfaces';

export function scanSource(file: string, text: string): HighlightFinding[] {
  const findings: HighlightFinding[] = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = (lines[i] ?? '').replace(/(?:hover|focus|focus-visible|active):bg-accent/g, '');
    if (CONDITIONAL_BG_ACCENT.test(line)) {
      findings.push({ file, line: i + 1, snippet: (lines[i] ?? '').trim().slice(0, 120) });
    }
  }
  return findings;
}
