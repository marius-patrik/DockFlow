/**
 * Validate the shape GitHub requires of dependabot.yml well enough to
 * catch the common mistakes before a commit: version 2, an updates
 * list, and ecosystem/directory/schedule on every entry. Returns
 * human-readable problems; empty means the config is plausible.
 */
export function validateDependabotConfig(text: string): string[] {
  const problems: string[] = [];
  if (!/^version:\s*2\s*$/m.test(text)) problems.push('Missing "version: 2" at the top level.');
  if (!/^updates:\s*$/m.test(text)) {
    problems.push('Missing top-level "updates:" list.');
    return problems;
  }
  const entries = text.split(/^\s*-\s+package-ecosystem:/m).slice(1);
  if (entries.length === 0) {
    problems.push('No update entries: add at least one "- package-ecosystem:" item.');
    return problems;
  }
  entries.forEach((entry, index) => {
    const label = `Update entry ${index + 1}`;
    if (!/^\s*["']?[A-Za-z0-9-]+["']?\s*$/m.test(entry.split('\n')[0] ?? '')) {
      problems.push(`${label}: package-ecosystem needs a value such as "npm" or "github-actions".`);
    }
    if (!/^\s*directory:/m.test(entry) && !/^\s*directories:/m.test(entry)) {
      problems.push(`${label}: missing "directory:" (use "/" for the repository root).`);
    }
    if (!/^\s*schedule:/m.test(entry)) {
      problems.push(`${label}: missing "schedule:" with an interval.`);
    } else if (!/interval:\s*["']?(daily|weekly|monthly)["']?/.test(entry)) {
      problems.push(`${label}: schedule interval must be daily, weekly, or monthly.`);
    }
  });
  return problems;
}
