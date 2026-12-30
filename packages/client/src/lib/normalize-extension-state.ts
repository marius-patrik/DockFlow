import { validateExtensionManifest } from './validate-extension-manifest';
import { BUILTIN_EXTENSIONS, type ExtensionState, type VideoExtension } from './video-extensions';

export function normalizeExtensionState(input: unknown): ExtensionState {
  const raw = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
  const byId = new Map<string, VideoExtension>();
  if (Array.isArray(raw.userExtensions)) {
    for (const entry of raw.userExtensions.slice(0, 64)) {
      const checked = validateExtensionManifest(entry);
      if (checked.ok && checked.extension) byId.set(checked.extension.id, checked.extension);
    }
  }
  const builtinIds = new Set(BUILTIN_EXTENSIONS.map((ext) => ext.id));
  const disabledBuiltinIds = Array.isArray(raw.disabledBuiltinIds)
    ? [
        ...new Set(
          raw.disabledBuiltinIds.filter(
            (entry): entry is string => typeof entry === 'string' && builtinIds.has(entry),
          ),
        ),
      ]
    : [];
  return { userExtensions: [...byId.values()], disabledBuiltinIds };
}
