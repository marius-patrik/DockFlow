export const CONTENT_CONTROL_KINDS = [
  'rich-text',
  'plain-text',
  'picture',
  'combo-box',
  'drop-down-list',
  'date-picker',
  'checkbox',
  'repeating-section',
  'building-block-gallery',
  'group',
] as const;

export type ContentControlKind = (typeof CONTENT_CONTROL_KINDS)[number];

export interface ContentControlOption {
  label: string;
  value: string;
}

export type ContentControlShowAs = 'bounding-box' | 'tags' | 'none';

export interface ContentControl {
  id: string;
  kind: ContentControlKind;
  title: string;
  tag: string;
  /** Text / choice / ISO date / building-block id, per kind. */
  value: string;
  checked: boolean;
  options: ContentControlOption[];
  items: string[];
  children: ContentControl[];
  pictureSrc: string;
  pictureAlt: string;
  placeholder: string;
  lockContent: boolean;
  lockDeletion: boolean;
  cannotDelete: boolean;
  xmlMapping: string;
  allowParagraphs: boolean;
  showAs: ContentControlShowAs;
  colour: string;
}

export interface ContentControlCatalogueEntry {
  kind: ContentControlKind;
  label: string;
  description: string;
}

export const CONTENT_CONTROL_CATALOGUE: ContentControlCatalogueEntry[] = [
  { kind: 'rich-text', label: 'Rich text', description: 'Formatted text region' },
  { kind: 'plain-text', label: 'Plain text', description: 'Unformatted text, one line by default' },
  { kind: 'picture', label: 'Picture', description: 'A single picture reference' },
  { kind: 'combo-box', label: 'Combo box', description: 'Pick from a list or type a value' },
  { kind: 'drop-down-list', label: 'Drop-down list', description: 'Pick one value from a list' },
  { kind: 'date-picker', label: 'Date picker', description: 'Calendar date, stored ISO' },
  { kind: 'checkbox', label: 'Checkbox', description: 'Checked or unchecked' },
  {
    kind: 'repeating-section',
    label: 'Repeating section',
    description: 'A section whose item repeats',
  },
  {
    kind: 'building-block-gallery',
    label: 'Building block gallery',
    description: 'Pick a Quick Parts building block',
  },
  { kind: 'group', label: 'Group', description: 'Groups controls; locks propagate' },
];

export const MAX_DEPTH = 6;

export const MAX_OPTIONS = 200;

export const MAX_ITEMS = 500;

export const MAX_CHILDREN = 100;

export const PLACEHOLDERS: Record<ContentControlKind, string> = {
  'rich-text': 'Click or tap here to enter text.',
  'plain-text': 'Click or tap here to enter text.',
  picture: 'Click or tap here to insert a picture.',
  'combo-box': 'Choose an item.',
  'drop-down-list': 'Choose an item.',
  'date-picker': 'Click or tap to enter a date.',
  checkbox: '',
  'repeating-section': 'Click or tap here to enter text.',
  'building-block-gallery': 'Choose a building block.',
  group: '',
};

export interface ContentControlValidation {
  valid: boolean;
  errors: string[];
}

export type DocNode = {
  type?: string;
  attrs?: Record<string, unknown>;
  content?: DocNode[];
  [key: string]: unknown;
};

export interface CollectedContentControl {
  control: ContentControl;
  blockIndex: number;
  index: number;
  parentId: string | null;
  ancestorIds: string[];
}

export type CustomXmlMap = Record<string, string>;

export type ContentControlAction = 'edit-value' | 'delete' | 'edit-properties';

export const LEGACY_FORM_FIELDS = ['FORMTEXT', 'FORMCHECKBOX', 'FORMDROPDOWN'] as const;

export { addRepeatingItem } from './add-repeating-item';
export { applyXmlMapping } from './apply-xml-mapping';
export { canEditContentControl } from './can-edit-content-control';
export { canEditLegacyFormField } from './can-edit-legacy-form-field';
export { collectContentControls } from './collect-content-controls';
export { contentControlCatalogue } from './content-control-catalogue';
export { contentControlDisplayText } from './content-control-display-text';
export { createContentControl } from './create-content-control';
export { normalizeContentControl } from './normalize-content-control';
export { normalizeXmlMappingPath } from './normalize-xml-mapping-path';
export { protectionViolation } from './protection-violation';
export { removeRepeatingItem } from './remove-repeating-item';
export { setRepeatingItem } from './set-repeating-item';
export { validateContentControl } from './validate-content-control';
