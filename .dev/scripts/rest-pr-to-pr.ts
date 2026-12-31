/** REST pulls payload -> the PR shape hygiene/land-all consume. */
export function restPrToPr(raw: Record<string, unknown>): {
  number: number;
  headRefName: string;
  headRefOid: string;
  baseRefName: string;
  isDraft: boolean;
  labels: { name: string }[];
  autoMergeRequest: unknown;
  mergeStateStatus?: string | undefined;
  isExternal: boolean;
} {
  const head = raw.head as
    | { ref?: string; sha?: string; repo?: { full_name?: string } | null }
    | undefined;
  const base = raw.base as { ref?: string; repo?: { full_name?: string } | null } | undefined;
  const mergeableState = typeof raw.mergeable_state === 'string' ? raw.mergeable_state : undefined;
  return {
    number: Number(raw.number),
    headRefName: head?.ref ?? '',
    headRefOid: head?.sha ?? '',
    baseRefName: base?.ref ?? '',
    isDraft: raw.draft === true,
    labels: ((raw.labels as { name: string }[] | undefined) ?? []).map((l) => ({ name: l.name })),
    autoMergeRequest: raw.auto_merge ?? null,
    // Outside PR (fork head, or author not owner/member/collaborator):
    // allowed to exist, never auto-merged; the owner approves (2026-12-29).
    isExternal:
      (head?.repo?.full_name !== undefined &&
        base?.repo?.full_name !== undefined &&
        head.repo.full_name !== base.repo.full_name) ||
      (typeof raw.author_association === 'string' &&
        !['OWNER', 'MEMBER', 'COLLABORATOR'].includes(raw.author_association)),
    // REST mergeable_state vocabulary -> mergeStateStatus tiers.
    ...(mergeableState === 'clean' || mergeableState === 'has_hooks'
      ? { mergeStateStatus: 'CLEAN' }
      : mergeableState === 'unstable' || mergeableState === 'blocked'
        ? { mergeStateStatus: 'BLOCKED' }
        : mergeableState === 'behind'
          ? { mergeStateStatus: 'BEHIND' }
          : mergeableState === 'dirty'
            ? { mergeStateStatus: 'DIRTY' }
            : mergeableState === 'draft'
              ? { mergeStateStatus: 'DRAFT' }
              : {}),
  };
}
