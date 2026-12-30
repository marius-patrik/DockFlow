import { ALLOWED_BRANCH, type ClientFreeze } from './client-freeze';
import { isBatchBranch } from './is-batch-branch';

/** Same gate for a bare branch tip (land-all selection). */
export function freezeAllowsBranch(branch: string, freeze: ClientFreeze): boolean {
  if (!freeze.active) return true;
  return isBatchBranch(branch) || ALLOWED_BRANCH.test(branch);
}
