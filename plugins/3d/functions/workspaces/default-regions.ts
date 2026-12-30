import type { BlenderEditorArea } from '../scene-types';

export function defaultRegions(): BlenderEditorArea['regions'] {
  return {
    header: { collapsed: false, side: 'top' },
    toolShelf: { collapsed: false, side: 'left' },
    sidebar: { collapsed: true, side: 'right' },
    statusBar: { collapsed: false, side: 'bottom' },
  };
}
