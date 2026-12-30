import { layoutDocumentFromProfileLayer } from './layout-document-from-profile-layer';
import { patchLayoutDocument } from './patch-layout-document';
import type { ProfileLayoutLayer } from './profile-layout-layer';
import { type LayoutDocument } from './types';

/**
 * Stack profile layout layers parent-first (PLAN 27, the `extends`
 * chain): the first layer resolves to its tree, each later layer
 * either replaces the whole root (explicit `root` / stored tree),
 * patches subtrees by node id, or — a settings-only layer — keeps
 * the inherited tree and merges its settings over it. Settings
 * merge shallowly, later layer wins, exactly like the theme stack
 * merges layer settings. Patch ids that match nothing accumulate in
 * `missingPatches` for diagnostics. Pure.
 */
export interface StackedProfileLayout {
  document: LayoutDocument;
  missingPatches: string[];
}

export function stackProfileLayoutLayers(
  layers: readonly ProfileLayoutLayer[],
): StackedProfileLayout {
  const [first, ...rest] = layers;
  if (!first) throw new Error('layout stack: at least one profile layer is required');
  let document = layoutDocumentFromProfileLayer(first);
  const missingPatches: string[] = [];
  for (const layer of rest) {
    const hasTree =
      layer.root !== undefined ||
      (layer.settings?.['general.declarativeLayout'] !== undefined &&
        layer.settings?.['general.declarativeLayout'] !== null) ||
      layer.settings?.['general.shellLayout'] !== undefined;
    if (hasTree) {
      const next = layoutDocumentFromProfileLayer(layer);
      document = {
        ...next,
        settings: { ...document.settings, ...next.settings },
      };
      continue;
    }
    const own = layoutDocumentFromProfileLayer({
      label: layer.label,
      settings: layer.settings,
    });
    // A settings-only layer derives a tree from its placement keys;
    // that derived tree is a seed, not an override — the inherited
    // tree stays, only settings merge. A patch then edits the
    // inherited tree by id.
    document = {
      ...document,
      label: layer.label ?? document.label,
      settings: { ...document.settings, ...own.settings },
    };
    if (layer.patch && Object.keys(layer.patch).length > 0) {
      const result = patchLayoutDocument(document, layer.patch);
      document = result.document;
      missingPatches.push(...result.missing);
    }
  }
  return { document, missingPatches };
}
