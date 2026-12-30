import type { MergeGuidance } from '@dockflow/lib/github-pr-readiness';

/** Human guidance for GitHub's mergeable_state plus behind-by count. */
export function mergeGuidance(input: {
  mergeable: boolean | null;
  mergeableState: string | null;
  draft: boolean;
  behindBy: number | null;
}): MergeGuidance {
  const behind = input.behindBy ?? 0;
  if (input.draft) {
    return {
      state: 'draft',
      label: 'Draft',
      guidance: 'Mark the pull request ready for review before merging.',
      canMerge: false,
      canUpdateBranch: behind > 0,
    };
  }
  if (input.mergeable === false || input.mergeableState === 'dirty') {
    return {
      state: 'dirty',
      label: 'Merge conflicts',
      guidance:
        'This branch conflicts with the base branch. Resolve the conflicts locally (merge or rebase the base branch, fix the conflicting files, push) — GitHub cannot resolve them through the API.',
      canMerge: false,
      canUpdateBranch: false,
    };
  }
  switch (input.mergeableState) {
    case 'clean':
      return {
        state: 'clean',
        label: 'Ready to merge',
        guidance: 'No conflicts and required checks and reviews are satisfied.',
        canMerge: true,
        canUpdateBranch: behind > 0,
      };
    case 'blocked':
      return {
        state: 'blocked',
        label: 'Blocked',
        guidance:
          'Merging is blocked by branch protection: required reviews, required status checks, or an unresolved conversation still need attention.',
        canMerge: false,
        canUpdateBranch: behind > 0,
      };
    case 'behind':
      return {
        state: 'behind',
        label: 'Branch out of date',
        guidance:
          'The head branch is behind the base branch and branch protection requires it to be up to date. Update the branch, then let checks run again.',
        canMerge: false,
        canUpdateBranch: true,
      };
    case 'unstable':
      return {
        state: 'unstable',
        label: 'Checks failing',
        guidance:
          'Mergeable, but some non-required status checks are failing or still running. Review the Checks section before merging.',
        canMerge: true,
        canUpdateBranch: behind > 0,
      };
    case 'has_hooks':
      return {
        state: 'has_hooks',
        label: 'Mergeable with hooks',
        guidance: 'Mergeable; pre-receive hooks will run on merge and may reject it.',
        canMerge: true,
        canUpdateBranch: behind > 0,
      };
    case 'draft':
      return {
        state: 'draft',
        label: 'Draft',
        guidance: 'Mark the pull request ready for review before merging.',
        canMerge: false,
        canUpdateBranch: behind > 0,
      };
    default:
      return {
        state: 'unknown',
        label: 'Mergeability unknown',
        guidance:
          input.mergeable === null
            ? 'GitHub is still computing mergeability. Refresh in a few seconds.'
            : 'GitHub has not reported a merge state yet. Refresh to recompute.',
        canMerge: input.mergeable === true,
        canUpdateBranch: behind > 0,
      };
  }
}
