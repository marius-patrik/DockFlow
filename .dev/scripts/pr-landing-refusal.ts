import { PR_LANDING_FLAGS } from './landing-merge';

/**
 * Refusal for arguments that ask this tooling to land through a
 * PR (or a parallel/speculative batch train): `dev` lands by
 * serial integrator direct-push; PRs are promotion, external and
 * risky-review only, and external PRs merge only with the
 * maintainer\'s approval. Returns null when the args are clean.
 */
export function prLandingRefusal(args: string[]): string | null {
  const baseArg = args.find((a) => a === '--base' || a.startsWith('--base='));
  const baseValue = baseArg?.startsWith('--base=')
    ? baseArg.slice('--base='.length)
    : baseArg
      ? args[args.indexOf(baseArg) + 1]
      : undefined;
  if (baseArg && baseValue !== 'dev') {
    return (
      `--base ${baseValue ?? ''} refused: this tooling lands into dev only, by direct push. ` +
      'main is promotion-only (PR dev -> main, maintainer merges); external and risky-review PRs ' +
      'are merged by the maintainer, never auto-merged here.'
    );
  }
  const flag = args.find((a) => PR_LANDING_FLAGS.some((f) => a === f || a.startsWith(`${f}=`)));
  if (flag) {
    return (
      `${flag} refused: dev lands by serial integrator direct-push, not PR landing. ` +
      'PRs serve dev->main promotion, external contributions and risky changes needing review; ' +
      "external PRs are never auto-merged and merge only with the maintainer's approval."
    );
  }
  return null;
}
