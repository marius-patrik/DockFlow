import type { EditorGroupLayoutId } from '@dockflow/plugin-code/functions/editor-group-layout';
import { distributePanels } from '@/lib/distribute-panels';
import { editorGroupLayoutPreset } from '@/lib/editor-group-layout-preset';
import { saveLayout } from './save-layout';
import { api } from './set-api';
import { syncStore } from './sync-store';

/**
 * Apply an editor group layout preset to the main grid: create the
 * preset's group slots (splitting from earlier slots per the preset
 * data), redistribute the grid panels across them in tab order, and
 * let the emptied surplus groups collapse away. Edge areas and
 * floating groups are untouched. Returns false when there is no grid
 * panel to arrange (an all-empty preset would be invisible anyway).
 */
export function applyEditorGroupLayout(id: EditorGroupLayoutId): boolean {
  const preset = editorGroupLayoutPreset(id);
  if (!api || !preset) return false;
  const gridGroups = api.groups.filter((group) => group.api.location.type === 'grid');
  const panels = gridGroups.flatMap((group) => group.panels);
  if (panels.length === 0) return false;
  const activeId = api.activePanel?.id;
  const first = gridGroups[0] ?? api.addGroup();
  const slots = [first];
  for (const slot of preset.slots.slice(1)) {
    const reference = slots[slot.from ?? 0] ?? first;
    slots.push(api.addGroup({ referenceGroup: reference, direction: slot.direction ?? 'right' }));
  }
  const distribution = distributePanels(
    panels.map((panel) => panel.id),
    slots.length,
  );
  distribution.forEach((panelIds, slotIndex) => {
    for (const panelId of panelIds) {
      const panel = api?.getPanel(panelId);
      if (panel && panel.group.id !== (slots[slotIndex]?.id ?? '')) {
        panel.api.moveTo({ group: slots[slotIndex]! });
      }
    }
  });
  const active = activeId ? api.getPanel(activeId) : undefined;
  (active ?? panels[0])?.api.setActive();
  syncStore();
  saveLayout();
  return true;
}
