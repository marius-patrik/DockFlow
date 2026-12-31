import type { LocationKind } from './music-residency';
import type { DeleteCopyPlan } from './music-residency-depth';

/** Deleting one copy never silently deletes the recording. */
export function deleteCopyPlan(input: {
  kind: LocationKind;
  copyCount: number;
  confirmed?: boolean | undefined;
}): DeleteCopyPlan {
  const reasons: string[] = [];
  if (input.kind === 'remote' || input.kind === 'youtube' || input.kind === 'relay')
    reasons.push('Remote copies are references; removing one only unlinks it');
  const onlyCopy = input.copyCount <= 1;
  if (onlyCopy && !input.confirmed)
    reasons.push('This is the only copy; deleting it removes the recording from the library');
  return {
    allowed: !(onlyCopy && !input.confirmed),
    reasons,
    requiresConfirmation: onlyCopy,
  };
}
