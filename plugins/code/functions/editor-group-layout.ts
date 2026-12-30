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
