import { decideUpdate } from './decide-update';
import { dryRun, force, type PullRequestSummary, repo } from './update-pr-branches';
import { behindBy } from './update-pr-branches-behind-by';
import { gitOk } from './update-pr-branches-git-ok';
import { rebaseAndFormat } from './update-pr-branches-rebase-and-format';

export async function updatePull(pr: PullRequestSummary): Promise<string> {
  const behind = await behindBy(pr);
  const decision = decideUpdate(pr, repo, behind, force);
  const upToDate = decision.action === 'skip' && decision.reason === 'already up to date';
  if (decision.action === 'skip' && !upToDate)
    return `#${pr.number} skip (${decision.reason}, behind ${behind})`;
  if (dryRun)
    return `#${pr.number} would ${behind > 0 ? `rebase onto ${pr.baseRef}` : 'format-check'} (behind ${behind})`;
  try {
    return await rebaseAndFormat(pr, behind);
  } catch (error) {
    gitOk('rebase', '--abort');
    gitOk('checkout', '--', '.');
    return `#${pr.number} ERROR: ${error instanceof Error ? error.message.slice(0, 300) : String(error)}`;
  }
}
