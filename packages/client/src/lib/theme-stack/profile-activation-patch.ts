import { expandedProfileStack } from './expanded-profile-stack';
import { findProfile } from './find-profile';
import type { ProfileState } from './part-01';
import { stackPatch } from './stack-patch';

/**
 * Patch that activates a profile atomically: stack = the expanded
 * inheritance stack (parents first), base = resolved stack, settings =
 * the target profile's own snapshot (see stackPatch). Caller passes
 * the patch to updateSettingsValues; pre-loading lazy built-ins for
 * the whole chain first makes the resolved base complete.
 */
export function profileActivationPatch(
  values: Record<string, unknown>,
  state: ProfileState,
  profileId: string,
): Record<string, unknown> | null {
  if (!findProfile(state, profileId)) return null;
  return stackPatch(values, state, expandedProfileStack(state, profileId), profileId);
}
