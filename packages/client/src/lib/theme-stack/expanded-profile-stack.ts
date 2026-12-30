import type { ProfileState, StackLayerRef } from './part-01';
import { profileChain } from './profile-chain';

/**
 * Activation stack for a profile: every chain profile's layers in
 * manifest order, root first, so the child overrides the parent per
 * key. Lazy built-ins contribute refs before their documents load
 * (ensureStackProfiles loads by stack id and re-resolves); a user
 * profile layer with no document contributes nothing.
 */
export function expandedProfileStack(state: ProfileState, profileId: string): StackLayerRef[] {
  return profileChain(state, profileId).flatMap((profile) =>
    profile.manifest.stack
      .filter((kind) => profile.layers[kind] || profile.builtin)
      .map((kind) => ({ profileId: profile.manifest.id, kind, enabled: true })),
  );
}
