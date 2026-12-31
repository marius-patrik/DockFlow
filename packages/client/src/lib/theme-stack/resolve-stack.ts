import { profileSettingsFromLayoutDocument } from '@/lib/declarative-layout/profile-settings-from-layout-document';
import { stackProfileLayoutLayers } from '@/lib/declarative-layout/stack-profile-layout-layers';
import { findProfile } from './find-profile';
import { mergeLayerSettings } from './merge-layer-settings';
import type { ProfileState, ThemeLayerDoc } from './part-01';

/** Resolve the enabled stack layers, in order, into one settings patch. */
export function resolveStack(state: ProfileState): Record<string, unknown> {
  const resolved: Record<string, unknown> = {};
  const layoutLayers: ThemeLayerDoc[] = [];
  for (const ref of state.stack) {
    if (!ref.enabled) continue;
    const doc = findProfile(state, ref.profileId)?.layers[ref.kind];
    if (doc) {
      mergeLayerSettings(resolved, doc.settings);
      if (ref.kind === 'layout') layoutLayers.push(doc);
    }
  }
  // Declarative layout trees (PLAN 27): when any layout layer carries
  // an explicit root/patch, the stacked tree is the structure and
  // resolves into `general.declarativeLayout` alongside the merged
  // settings. A malformed tree fails closed to the plain settings
  // merge — the shell never composes blank.
  if (
    layoutLayers.some(
      (doc) => doc.root !== undefined || doc.patch !== undefined || doc.detached !== undefined,
    )
  ) {
    try {
      const { document } = stackProfileLayoutLayers(layoutLayers);
      mergeLayerSettings(resolved, profileSettingsFromLayoutDocument(document));
    } catch {
      // Plain settings merge above already applied.
    }
  }
  return resolved;
}
