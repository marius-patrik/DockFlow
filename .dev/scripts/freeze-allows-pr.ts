import {
  ALLOWED_BRANCH,
  ALLOWED_LABELS,
  ALLOWED_TITLE,
  type ClientFreeze,
  type FreezePr,
} from './client-freeze';
import { isBatchBranch } from './is-batch-branch';

/**
 * May automation arm/land this PR under the freeze? Default is
 * NO: a PR must prove it is a batch or fix/process/client work
 * (allowlist, batch branch, label, conventional fix-type title,
 * or fix/process branch name). Feature work never qualifies.
 */
export function freezeAllowsPr(pr: FreezePr, freeze: ClientFreeze): boolean {
  if (!freeze.active) return true;
  if (freeze.heldPrNumbers.includes(pr.number)) return false;
  if (freeze.allowedPrNumbers.includes(pr.number)) return true;
  if (isBatchBranch(pr.headRefName)) return true;
  if ((pr.labels ?? []).some((l) => ALLOWED_LABELS.has(l.name))) return true;
  if (ALLOWED_TITLE.test(pr.title ?? '')) return true;
  return ALLOWED_BRANCH.test(pr.headRefName ?? '');
}
