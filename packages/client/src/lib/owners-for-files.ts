import type { CodeownersRule, FileOwners } from '@dockflow/lib/github-pr-readiness';
import { codeownersPatternMatches } from './codeowners-pattern-matches';

/** Owners for each changed file: the last matching CODEOWNERS rule wins. */
export function ownersForFiles(rules: CodeownersRule[], paths: string[]): FileOwners[] {
  return paths.map((path) => {
    let matched: CodeownersRule | null = null;
    for (const rule of rules) {
      if (codeownersPatternMatches(rule.pattern, path)) matched = rule;
    }
    return { path, owners: matched?.owners ?? [], pattern: matched?.pattern ?? null };
  });
}
