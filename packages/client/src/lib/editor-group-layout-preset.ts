import {
  EDITOR_GROUP_LAYOUTS,
  type EditorGroupLayoutPreset,
} from '@dockflow/plugin-code/functions/editor-group-layout';

export function editorGroupLayoutPreset(id: string): EditorGroupLayoutPreset | undefined {
  return EDITOR_GROUP_LAYOUTS.find((preset) => preset.id === id);
}
