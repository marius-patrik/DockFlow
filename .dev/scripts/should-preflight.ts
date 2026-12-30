/** Push-path enforcement decision (pure, unit-tested): preflight
 * gates a push of exactly the checked-out branch (the sanctioned
 * github-push path; VM hooks are wiped by the git wrapper, so this
 * is the VM enforcement). Batch/--all pushes of other branches are
 * gated by land-all's own verify; explicit skip is loud, never
 * silent. */
export function shouldPreflight(input: {
  branches: string[];
  current: string;
  skip: boolean;
}): boolean {
  if (input.skip) return false;
  return input.branches.length === 1 && input.branches[0] === input.current && input.current !== '';
}
