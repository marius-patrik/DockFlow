import { type ContentControl, type ContentControlKind, PLACEHOLDERS } from './content-controls';
import { nextControlId } from './content-controls-next-control-id';
import { BUILDING_BLOCKS } from './insert-text';
import { normalizeContentControl } from './normalize-content-control';

/** Create a control of `kind` with Word-like defaults, then overrides. */
export function createContentControl(
  kind: ContentControlKind,
  overrides: Partial<ContentControl> = {},
): ContentControl {
  const base: ContentControl = {
    id: nextControlId(kind),
    kind,
    title: '',
    tag: '',
    value: '',
    checked: false,
    options:
      kind === 'combo-box' || kind === 'drop-down-list'
        ? [
            { label: 'Option 1', value: 'Option 1' },
            { label: 'Option 2', value: 'Option 2' },
          ]
        : kind === 'building-block-gallery'
          ? BUILDING_BLOCKS.map((block) => ({ label: block.name, value: block.id }))
          : [],
    items: kind === 'repeating-section' ? [''] : [],
    children:
      kind === 'group'
        ? [
            createContentControl('plain-text', { placeholder: 'Grouped text.' }),
            createContentControl('checkbox'),
          ]
        : [],
    pictureSrc: '',
    pictureAlt: '',
    placeholder: PLACEHOLDERS[kind],
    lockContent: false,
    lockDeletion: false,
    cannotDelete: false,
    xmlMapping: '',
    allowParagraphs: false,
    showAs: 'bounding-box',
    colour: '',
  };
  return normalizeContentControl({ ...base, ...overrides, kind });
}
