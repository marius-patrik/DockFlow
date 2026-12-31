import type { Claim } from './efficiency';

export function claimConflict(
  claims: Claim[],
  next: Pick<Claim, 'branch' | 'domain' | 'files'>,
): Claim | undefined {
  const files = new Set(next.files);
  return claims.find(
    (claim) =>
      claim.branch !== next.branch &&
      (claim.domain === next.domain || claim.files.some((file) => files.has(file))),
  );
}
