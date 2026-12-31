import type { BlenderEditorArea, BlenderEditorType } from '../scene-types';
import { bool } from './bool';
import { clamp } from './clamp';
import { defaultRegions } from './default-regions';
import { num } from './num';
import { str } from './str';
import { WORKSPACES_CATALOGUE } from './workspaces-catalogue';

export function normalizeArea(
  raw: Partial<BlenderEditorArea> | undefined,
  index: number,
): BlenderEditorArea {
  const type = (WORKSPACES_CATALOGUE.editorTypes as readonly string[]).includes(raw?.type ?? '')
    ? (raw?.type as BlenderEditorType)
    : 'viewport3d';
  const region = (
    value: Partial<BlenderEditorArea['regions']['header']> | undefined,
    fallback: BlenderEditorArea['regions']['header'],
  ) => ({
    collapsed: bool(value?.collapsed, fallback.collapsed),
    side: (['left', 'right', 'top', 'bottom'].includes(value?.side ?? '')
      ? value?.side
      : fallback.side) as BlenderEditorArea['regions']['header']['side'],
  });
  const defaults = defaultRegions();
  return {
    id: str(raw?.id) || `area-${index + 1}`,
    type,
    x: clamp(num(raw?.x, 0), 0, 0.99),
    y: clamp(num(raw?.y, 0), 0, 0.99),
    width: clamp(num(raw?.width, 1), 0.01, 1),
    height: clamp(num(raw?.height, 1), 0.01, 1),
    regions: {
      header: region(raw?.regions?.header, defaults.header),
      toolShelf: region(raw?.regions?.toolShelf, defaults.toolShelf),
      sidebar: region(raw?.regions?.sidebar, defaults.sidebar),
      statusBar: region(raw?.regions?.statusBar, defaults.statusBar),
    },
  };
}
