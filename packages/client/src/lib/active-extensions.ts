import { BUILTIN_EXTENSIONS, type ExtensionState, type VideoExtension } from './video-extensions';

export function activeExtensions(state: ExtensionState): VideoExtension[] {
  const disabled = new Set(state.disabledBuiltinIds);
  return [...BUILTIN_EXTENSIONS.filter((ext) => !disabled.has(ext.id)), ...state.userExtensions];
}
