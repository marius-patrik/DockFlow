/** Copy lint (§23): voice wordlist + placeholder-is-not-a-label. */
export interface CopyFinding {
  key: string;
  rule: 'voice' | 'placeholder-label';
  detail: string;
}

const BANNED = ['oops', 'whoops', 'uh oh', 'simply', 'just click', 'please note'];

export function copyLint(entries: Record<string, string>): CopyFinding[] {
  const findings: CopyFinding[] = [];
  for (const [key, value] of Object.entries(entries)) {
    const lower = value.toLowerCase();
    for (const word of BANNED)
      if (lower.includes(word))
        findings.push({ key, rule: 'voice', detail: `voice wordlist: "${word}"` });
    if (key.toLowerCase().includes('placeholder') && value.trim().endsWith(':'))
      findings.push({
        key,
        rule: 'placeholder-label',
        detail: 'placeholder reads as a label; placeholders are examples',
      });
  }
  return findings;
}
