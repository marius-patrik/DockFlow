import { canonicalSerialize } from './canonical-serialize';
import { contentHash } from './content-hash';
import { roundTripDiff } from './round-trip-diff';

export function roundTripHarness(before: unknown, after: unknown) {
  const diff = roundTripDiff(before, after);
  return {
    ...diff,
    hashBefore: contentHash(canonicalSerialize(before ?? null)),
    hashAfter: contentHash(canonicalSerialize(after ?? null)),
    byteStable: canonicalSerialize(before ?? null) === canonicalSerialize(after ?? null),
  };
}
