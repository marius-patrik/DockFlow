import { isRecord } from './is-record';
import { parseLayerDoc } from './parse-layer-doc';
import { type ProfileFolder, THEME_LAYER_KINDS, type ThemeLayerKind } from './part-01';

export function parseProfileFolder(raw: unknown): ProfileFolder | null {
  if (!isRecord(raw) || !isRecord(raw.manifest) || !isRecord(raw.layers)) return null;
  const id = typeof raw.manifest.id === 'string' ? raw.manifest.id.trim() : '';
  if (!/^[a-z0-9][a-z0-9-_]*$/i.test(id)) return null;
  const layers: ProfileFolder['layers'] = {};
  for (const kind of THEME_LAYER_KINDS) {
    const doc = parseLayerDoc(raw.layers[kind], kind);
    if (doc) layers[kind] = doc;
  }
  // A repeated kind would apply the same layer twice; keep first wins.
  const stack = Array.isArray(raw.manifest.stack)
    ? [
        ...new Set(
          raw.manifest.stack.filter((k): k is ThemeLayerKind =>
            THEME_LAYER_KINDS.includes(k as ThemeLayerKind),
          ),
        ),
      ]
    : THEME_LAYER_KINDS.filter((kind) => layers[kind]);
  const parent = typeof raw.manifest.extends === 'string' ? raw.manifest.extends.trim() : '';
  return {
    manifest: {
      id,
      label: typeof raw.manifest.label === 'string' && raw.manifest.label ? raw.manifest.label : id,
      description:
        typeof raw.manifest.description === 'string' ? raw.manifest.description : undefined,
      extends: /^[a-z0-9][a-z0-9-_]*$/i.test(parent) && parent !== id ? parent : undefined,
      stack: stack.length > 0 ? stack : THEME_LAYER_KINDS.filter((kind) => layers[kind]),
    },
    layers,
    codeProfile: isRecord(raw.codeProfile) ? raw.codeProfile : undefined,
  };
}
