import { EDITOR_FILE_PREFIX } from './panel-registry';

export function editorPanelId(path: string): string {
  return `${EDITOR_FILE_PREFIX}${path}`;
}
