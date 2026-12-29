/**
 * Editor group layout presets (general customisation, every profile):
 * a preset is data — an ordered list of group slots, each slot after
 * the first naming the earlier slot it splits from and the direction.
 * Applying a preset rearranges the main-grid groups into that shape
 * and redistributes the open panels across the slots in tab order.
 */

export type EditorGroupLayoutId =
  | 'single'
  | 'two-columns'
  | 'three-columns'
  | 'two-rows'
  | 'three-rows'
  | 'grid'
  | 'two-rows-right'
  | 'two-columns-bottom';

export interface EditorGroupSlot {
  /** Index of the earlier slot this one splits from; absent for slot 0. */
  from?: number;
  direction?: 'right' | 'below';
}

export interface EditorGroupLayoutPreset {
  id: EditorGroupLayoutId;
  label: string;
  slots: EditorGroupSlot[];
}

export const EDITOR_GROUP_LAYOUTS: EditorGroupLayoutPreset[] = [
  { id: 'single', label: 'Single', slots: [{}] },
  {
    id: 'two-columns',
    label: 'Two Columns',
    slots: [{}, { from: 0, direction: 'right' }],
  },
  {
    id: 'three-columns',
    label: 'Three Columns',
    slots: [{}, { from: 0, direction: 'right' }, { from: 1, direction: 'right' }],
  },
  {
    id: 'two-rows',
    label: 'Two Rows',
    slots: [{}, { from: 0, direction: 'below' }],
  },
  {
    id: 'three-rows',
    label: 'Three Rows',
    slots: [{}, { from: 0, direction: 'below' }, { from: 1, direction: 'below' }],
  },
  {
    id: 'grid',
    label: 'Grid (2x2)',
    slots: [
      {},
      { from: 0, direction: 'right' },
      { from: 0, direction: 'below' },
      { from: 1, direction: 'below' },
    ],
  },
  {
    id: 'two-rows-right',
    label: 'Two Rows Right',
    slots: [{}, { from: 0, direction: 'right' }, { from: 1, direction: 'below' }],
  },
  {
    id: 'two-columns-bottom',
    label: 'Two Columns Bottom',
    slots: [{}, { from: 0, direction: 'below' }, { from: 1, direction: 'right' }],
  },
];

export function editorGroupLayoutPreset(id: string): EditorGroupLayoutPreset | undefined {
  return EDITOR_GROUP_LAYOUTS.find((preset) => preset.id === id);
}

/**
 * Split panel ids across `slotCount` slots as contiguous chunks in
 * order; earlier slots take the remainder one each. Fewer panels than
 * slots leaves trailing slots empty (an empty editor group, like
 * VS Code); zero panels yields all-empty slots.
 */
export function distributePanels(panelIds: string[], slotCount: number): string[][] {
  const slots: string[][] = Array.from({ length: Math.max(1, slotCount) }, () => []);
  if (panelIds.length === 0) return slots;
  const base = Math.floor(panelIds.length / slots.length);
  const extra = panelIds.length % slots.length;
  let cursor = 0;
  for (let index = 0; index < slots.length; index++) {
    const size = base + (index < extra ? 1 : 0);
    slots[index] = panelIds.slice(cursor, cursor + size);
    cursor += size;
  }
  return slots;
}
