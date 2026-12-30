import type { BlenderInput } from '../scene-types';

export function exportKeymap(state: BlenderInput): string {
  return JSON.stringify(
    {
      format: 'dockflow-blender-keymap',
      version: 1,
      preset: state.preset,
      bindings: state.bindings,
      modalKeymaps: state.modalKeymaps,
      preferences: state.preferences,
    },
    null,
    2,
  );
}
