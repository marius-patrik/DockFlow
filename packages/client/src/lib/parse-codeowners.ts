import type { CodeownersRule } from '@dockflow/lib/github-pr-readiness';

/** Parse a CODEOWNERS file: comments and blank lines dropped, inline
 *  comments after owners stripped, owner tokens kept verbatim
 *  (@user, @org/team, or an email address). */
export function parseCodeowners(text: string): CodeownersRule[] {
  const rules: CodeownersRule[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const tokens = line.split(/\s+/);
    const pattern = tokens[0];
    if (!pattern) continue;
    const owners: string[] = [];
    for (const token of tokens.slice(1)) {
      if (token.startsWith('#')) break;
      if (token.startsWith('@') || token.includes('@')) owners.push(token);
    }
    rules.push({ pattern, owners });
  }
  return rules;
}
