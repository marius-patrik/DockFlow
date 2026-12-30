/**
 * Document content controls engine (Word parity §11, structured
 * document tags): 10-kind catalogue, junk-tolerant normalisation,
 * per-kind value validation, repeating-section and group operations,
 * in-model XML mapping, protection interplay with legacy form fields,
 * and the Typst marker clause. Contract:
 * .agents/notes/requirements/document-content-controls.md. Pure; context is injected.
 */
import { BUILDING_BLOCKS } from './insert-text';
import { canEdit, type ProtectSettings } from './review';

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

const MAX_DEPTH = 6;
const MAX_OPTIONS = 200;
const MAX_ITEMS = 500;
const MAX_CHILDREN = 100;

const str = (v: unknown, max = 4000): string => (typeof v === 'string' ? v.slice(0, max) : '');
const bool = (v: unknown): boolean => v === true;
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

let idCounter = 0;
function nextControlId(kind: ContentControlKind): string {
  idCounter += 1;
  return `cc-${kind}-${Date.now().toString(36)}-${idCounter.toString(36)}`;
}

/** Normalise an XML mapping path to `/segment/segment` form, or ''. */
export function normalizeXmlMappingPath(raw: unknown): string {
  const text = str(raw, 500).trim().replaceAll('.', '/');
  const segments = text
    .split('/')
    .map((segment) => segment.trim())
    .filter(Boolean);
  if (!segments.length) return '';
  if (!segments.every((segment) => /^[\p{L}_][\p{L}\p{N}_-]*$/u.test(segment))) return '';
  return `/${segments.join('/')}`;
}

function normalizeOption(raw: unknown): ContentControlOption {
  const r = (raw ?? {}) as Record<string, unknown>;
  const value = str(r.value, 500);
  return { label: str(r.label, 500) || value, value };
}

export function normalizeContentControl(raw: unknown, depth = 0): ContentControl {
  const r = (raw ?? {}) as Record<string, unknown>;
  const kind = CONTENT_CONTROL_KINDS.includes(r.kind as ContentControlKind)
    ? (r.kind as ContentControlKind)
    : 'rich-text';
  return {
    id: str(r.id, 120) || nextControlId(kind),
    kind,
    title: str(r.title, 200),
    tag: str(r.tag, 200),
    value: str(r.value, 100_000),
    checked: bool(r.checked),
    options: arr(r.options).slice(0, MAX_OPTIONS).map(normalizeOption),
    items: arr(r.items)
      .slice(0, MAX_ITEMS)
      .map((item) => str(item, 10_000)),
    children:
      depth >= MAX_DEPTH
        ? []
        : arr(r.children)
            .slice(0, MAX_CHILDREN)
            .map((child) => normalizeContentControl(child, depth + 1)),
    pictureSrc: str(r.pictureSrc, 2_000_000),
    pictureAlt: str(r.pictureAlt, 500),
    placeholder: str(r.placeholder, 500),
    lockContent: bool(r.lockContent),
    lockDeletion: bool(r.lockDeletion),
    cannotDelete: bool(r.cannotDelete),
    xmlMapping: normalizeXmlMappingPath(r.xmlMapping),
    allowParagraphs: bool(r.allowParagraphs),
    showAs: r.showAs === 'tags' || r.showAs === 'none' ? r.showAs : 'bounding-box',
    colour: /^#[0-9a-f]{6}$/i.test(str(r.colour, 7)) ? str(r.colour, 7).toLowerCase() : '',
  };
}

const PLACEHOLDERS: Record<ContentControlKind, string> = {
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

export function isContentControlEmpty(control: ContentControl): boolean {
  switch (control.kind) {
    case 'checkbox':
      return false;
    case 'picture':
      return !control.pictureSrc;
    case 'repeating-section':
      return control.items.every((item) => !item.trim());
    case 'group':
      return control.children.every(isContentControlEmpty);
    default:
      return !control.value.trim();
  }
}

/** Display text for a control; the placeholder is never content. */
export function contentControlDisplayText(control: ContentControl): string {
  switch (control.kind) {
    case 'checkbox':
      return control.checked ? '☑' : '☐';
    case 'picture':
      return control.pictureAlt || (control.pictureSrc ? '[picture]' : '');
    case 'repeating-section':
      return control.items.filter((item) => item.trim()).join('\n');
    case 'group':
      return control.children.map(contentControlDisplayText).filter(Boolean).join(' ');
    case 'building-block-gallery': {
      const block = BUILDING_BLOCKS.find((entry) => entry.id === control.value);
      if (block) return block.content;
      return control.options.find((option) => option.value === control.value)?.label ?? '';
    }
    case 'combo-box':
    case 'drop-down-list':
      return (
        control.options.find((option) => option.value === control.value)?.label ?? control.value
      );
    default:
      return control.value;
  }
}

function isIsoCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [, year, month, day] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  return (
    date.getUTCFullYear() === Number(year) &&
    date.getUTCMonth() === Number(month) - 1 &&
    date.getUTCDate() === Number(day)
  );
}

export interface ContentControlValidation {
  valid: boolean;
  errors: string[];
}

/** Per-kind value validation; empty is valid (placeholder shows). */
export function validateContentControl(raw: unknown): ContentControlValidation {
  const control = normalizeContentControl(raw);
  const errors: string[] = [];
  if (
    (control.kind === 'drop-down-list' || control.kind === 'building-block-gallery') &&
    control.value &&
    control.options.length &&
    !control.options.some((option) => option.value === control.value)
  ) {
    errors.push('value-not-in-list');
  }
  if (control.kind === 'date-picker' && control.value && !isIsoCalendarDate(control.value)) {
    errors.push('date-not-iso');
  }
  if (control.kind === 'plain-text' && !control.allowParagraphs && /[\r\n]/.test(control.value)) {
    errors.push('plain-text-multiline');
  }
  if (
    control.kind === 'picture' &&
    control.pictureSrc &&
    !/^(data:image\/|https?:\/\/|\/|\.\/)/.test(control.pictureSrc)
  ) {
    errors.push('picture-reference');
  }
  const rawObj = (raw ?? {}) as Record<string, unknown>;
  if (str(rawObj.xmlMapping, 500).trim() && !control.xmlMapping) {
    errors.push('xml-mapping-path');
  }
  for (const child of control.children) {
    errors.push(...validateContentControl(child).errors);
  }
  return { valid: errors.length === 0, errors: [...new Set(errors)] };
}

/* ---------------- Repeating section + group ---------------- */

export function addRepeatingItem(
  control: ContentControl,
  value = '',
  index?: number,
): ContentControl {
  const next = normalizeContentControl(control);
  const at =
    index === undefined ? next.items.length : Math.max(0, Math.min(index, next.items.length));
  next.items = [...next.items.slice(0, at), value.slice(0, 10_000), ...next.items.slice(at)].slice(
    0,
    MAX_ITEMS,
  );
  return next;
}

export function removeRepeatingItem(control: ContentControl, index: number): ContentControl {
  const next = normalizeContentControl(control);
  next.items = next.items.filter((_, i) => i !== index);
  return next;
}

export function setRepeatingItem(
  control: ContentControl,
  index: number,
  value: string,
): ContentControl {
  const next = normalizeContentControl(control);
  if (index >= 0 && index < next.items.length) next.items[index] = value.slice(0, 10_000);
  return next;
}

/** Group locks OR-propagate to every descendant. */
export function applyGroupLocks(control: ContentControl): ContentControl {
  const next = normalizeContentControl(control);
  const propagate = (node: ContentControl, locks: ContentControl): ContentControl => ({
    ...node,
    lockContent: node.lockContent || locks.lockContent,
    lockDeletion: node.lockDeletion || locks.lockDeletion,
    cannotDelete: node.cannotDelete || locks.cannotDelete,
    children: node.children.map((child) =>
      propagate(child, {
        ...locks,
        lockContent: locks.lockContent || node.lockContent,
        lockDeletion: locks.lockDeletion || node.lockDeletion,
        cannotDelete: locks.cannotDelete || node.cannotDelete,
      }),
    ),
  });
  return propagate(next, next);
}

/* ---------------- Document JSON ---------------- */

type DocNode = {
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

export function collectContentControls(doc: unknown): CollectedContentControl[] {
  const found: CollectedContentControl[] = [];
  const root = (doc ?? {}) as DocNode;
  const push = (
    control: ContentControl,
    blockIndex: number,
    parentId: string | null,
    ancestorIds: string[],
  ) => {
    found.push({ control, blockIndex, index: found.length, parentId, ancestorIds });
    for (const child of control.children) {
      push(child, blockIndex, control.id, [...ancestorIds, control.id]);
    }
  };
  const walk = (node: DocNode, blockIndex: number) => {
    if (node.type === 'contentControl') {
      push(normalizeContentControl(node.attrs?.control), blockIndex, null, []);
    }
    for (const child of node.content ?? []) walk(child, blockIndex);
  };
  (root.content ?? []).forEach((block, index) => {
    walk(block, index);
  });
  return found;
}

function mapDocControls(doc: unknown, map: (control: ContentControl) => ContentControl): unknown {
  const clone = JSON.parse(JSON.stringify(doc ?? { type: 'doc', content: [] })) as DocNode;
  const walk = (node: DocNode) => {
    if (node.type === 'contentControl') {
      node.attrs = { ...node.attrs, control: map(normalizeContentControl(node.attrs?.control)) };
    }
    for (const child of node.content ?? []) walk(child);
  };
  walk(clone);
  return clone;
}

/* ---------------- XML mapping (in-model) ---------------- */

export type CustomXmlMap = Record<string, string>;

function normalizeCustomXml(raw: unknown): CustomXmlMap {
  const out: CustomXmlMap = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [path, value] of Object.entries(raw as Record<string, unknown>).slice(0, 1000)) {
    const normalized = normalizeXmlMappingPath(path);
    if (normalized && typeof value === 'string') out[normalized] = value.slice(0, 100_000);
  }
  return out;
}

function setControlValueFromXml(control: ContentControl, value: string): ContentControl {
  if (control.kind === 'checkbox') return { ...control, checked: value === 'true' };
  if (control.kind === 'repeating-section') {
    return { ...control, items: value ? value.split('\n') : [] };
  }
  if (control.kind === 'picture') return { ...control, pictureSrc: value };
  return { ...control, value };
}

function controlValueForXml(control: ContentControl): string {
  if (control.kind === 'checkbox') return control.checked ? 'true' : 'false';
  if (control.kind === 'repeating-section') return control.items.join('\n');
  if (control.kind === 'picture') return control.pictureSrc;
  return control.value;
}

function mapControlTree(
  control: ContentControl,
  map: (node: ContentControl) => ContentControl,
): ContentControl {
  const mapped = map(control);
  return { ...mapped, children: mapped.children.map((child) => mapControlTree(child, map)) };
}

/** Map → controls: every mapped control takes its custom-XML value. */
export function resolveXmlMappings(
  doc: unknown,
  customXml: unknown,
): { doc: unknown; applied: string[] } {
  const map = normalizeCustomXml(customXml);
  const applied: string[] = [];
  const next = mapDocControls(doc, (control) =>
    mapControlTree(control, (node) => {
      if (node.xmlMapping && node.xmlMapping in map) {
        applied.push(node.xmlMapping);
        return setControlValueFromXml(node, map[node.xmlMapping] ?? '');
      }
      return node;
    }),
  );
  return { doc: next, applied };
}

/** Controls → map: every mapped control writes its value out. */
export function collectXmlMappings(doc: unknown): CustomXmlMap {
  const out: CustomXmlMap = {};
  for (const { control } of collectContentControls(doc)) {
    if (control.xmlMapping) out[control.xmlMapping] = controlValueForXml(control);
  }
  return out;
}

export function applyXmlMapping(
  doc: unknown,
  customXml: unknown,
  direction: 'to-controls' | 'to-xml',
): { doc: unknown; customXml: CustomXmlMap; applied: string[] } {
  if (direction === 'to-xml') {
    const collected = collectXmlMappings(doc);
    return {
      doc,
      customXml: { ...normalizeCustomXml(customXml), ...collected },
      applied: Object.keys(collected),
    };
  }
  const { doc: next, applied } = resolveXmlMappings(doc, customXml);
  return { doc: next, customXml: normalizeCustomXml(customXml), applied };
}

/* ---------------- Protection interplay (§9) ---------------- */

export type ContentControlAction = 'edit-value' | 'delete' | 'edit-properties';

export function canEditContentControl(
  protect: ProtectSettings,
  control: ContentControl,
  action: ContentControlAction,
  ancestors: ContentControl[] = [],
): { allowed: boolean; reason: string } {
  const chain = [control, ...ancestors];
  if (action === 'edit-value' && chain.some((node) => node.lockContent)) {
    return { allowed: false, reason: 'lock-content' };
  }
  if (action === 'delete' && chain.some((node) => node.lockDeletion || node.cannotDelete)) {
    return { allowed: false, reason: 'cannot-delete' };
  }
  if (action === 'edit-properties') {
    return protect.mode === 'none'
      ? { allowed: true, reason: 'unprotected' }
      : { allowed: false, reason: `blocked-by-${protect.mode}` };
  }
  return canEdit(protect, 'fill-form');
}

export const LEGACY_FORM_FIELDS = ['FORMTEXT', 'FORMCHECKBOX', 'FORMDROPDOWN'] as const;

export function isLegacyFormField(instruction: string): boolean {
  const name = instruction.trim().replace(/^\{+/, '').trim().split(/\s+/)[0]?.toUpperCase() ?? '';
  return (LEGACY_FORM_FIELDS as readonly string[]).includes(name);
}

export function canEditLegacyFormField(
  protect: ProtectSettings,
  instruction: string,
): { allowed: boolean; reason: string } {
  if (!isLegacyFormField(instruction)) return canEdit(protect, 'edit');
  return canEdit(protect, 'fill-form');
}

/** Strip the parts form-filling may change: control values + legacy results. */
function stripFillable(node: DocNode): DocNode {
  const next: DocNode = { ...node };
  if (node.type === 'contentControl') {
    const strip = (control: ContentControl): ContentControl => ({
      ...control,
      value: '',
      checked: false,
      items: [],
      pictureSrc: '',
      children: control.children.map(strip),
    });
    next.attrs = { ...node.attrs, control: strip(normalizeContentControl(node.attrs?.control)) };
  }
  if (node.type === 'field' && isLegacyFormField(str(node.attrs?.instruction, 2000))) {
    next.attrs = { ...node.attrs, result: '' };
  }
  if (node.content) next.content = node.content.map(stripFillable);
  return next;
}

function controlValueSignature(control: ContentControl): string {
  return JSON.stringify({
    value: control.value,
    checked: control.checked,
    items: control.items,
    pictureSrc: control.pictureSrc,
    children: control.children.map(controlValueSignature),
  });
}

/**
 * Whole-document protection check for the editor plugin. Returns a
 * refusal reason, or null when the change is allowed:
 * - lockContent / lockDeletion / cannotDelete hold in every mode;
 * - form-filling: only control values + legacy field results differ;
 * - read-only: nothing differs;
 * - comments/revisions: control values and deletions are refused,
 *   other editing (comment/revision marks) is the Review bar's domain.
 */
export function protectionViolation(
  oldDoc: unknown,
  newDoc: unknown,
  protect: ProtectSettings,
): string | null {
  const before = collectContentControls(oldDoc);
  const after = new Map(collectContentControls(newDoc).map((entry) => [entry.control.id, entry]));
  const byId = new Map(before.map((candidate) => [candidate.control.id, candidate.control]));
  for (const entry of before) {
    const ancestors = entry.ancestorIds
      .map((id) => byId.get(id))
      .filter((node): node is ContentControl => Boolean(node));
    const next = after.get(entry.control.id);
    if (!next) {
      const verdict = canEditContentControl(protect, entry.control, 'delete', ancestors);
      if (!verdict.allowed) return verdict.reason;
      continue;
    }
    if (
      controlValueSignature(entry.control) !== controlValueSignature(next.control) &&
      !canEditContentControl(protect, entry.control, 'edit-value', ancestors).allowed
    ) {
      return canEditContentControl(protect, entry.control, 'edit-value', ancestors).reason;
    }
  }
  if (protect.mode !== 'none') {
    const beforeIds = new Set(before.map((entry) => entry.control.id));
    if ([...after.keys()].some((id) => !beforeIds.has(id))) {
      return `blocked-by-${protect.mode}`;
    }
  }
  if (protect.mode === 'form-filling' || protect.mode === 'read-only') {
    const strip = protect.mode === 'form-filling' ? stripFillable : (node: DocNode) => node;
    const oldStripped = JSON.stringify(strip((oldDoc ?? {}) as DocNode));
    const newStripped = JSON.stringify(strip((newDoc ?? {}) as DocNode));
    if (oldStripped !== newStripped) return `blocked-by-${protect.mode}`;
  }
  return null;
}

/* ---------------- Typst ---------------- */

const escapeTypstText = (text: string): string => text.replace(/([\\#*_`$<>[\]@~])/g, '\\$1');

/**
 * Typst clause: metadata marker carrying the full model (exact
 * round-trip through the inline parser) plus the rendered value.
 * The placeholder is never rendered as content.
 */
export function contentControlTypst(raw: unknown): string {
  const control = normalizeContentControl(raw);
  const marker = encodeURIComponent(JSON.stringify(control));
  const head = `#metadata("dockflow-content-control:${marker}")`;
  if (control.kind === 'picture' && control.pictureSrc && !control.pictureSrc.startsWith('data:')) {
    const alt = control.pictureAlt
      ? `, alt: "${control.pictureAlt.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`
      : '';
    const src = control.pictureSrc.replaceAll('\\', '\\\\').replaceAll('"', '\\"');
    return `#box[${head}#image("${src}"${alt})]`;
  }
  const display = contentControlDisplayText(control);
  if (!display) return `#box[${head}]`;
  return `#box[${head}${escapeTypstText(display).replaceAll('\n', ' \\ ')}]`;
}

/** Recover a control from a Typst metadata marker, or null. */
export function parseContentControlTypstMarker(text: string): ContentControl | null {
  const match = /dockflow-content-control:([^")]+)/.exec(text);
  if (!match?.[1]) return null;
  try {
    return normalizeContentControl(JSON.parse(decodeURIComponent(match[1])));
  } catch {
    // Corrupt/foreign marker payload: no control to recover.
    return null;
  }
}

export function contentControlCatalogue() {
  return { kinds: CONTENT_CONTROL_CATALOGUE, legacyFormFields: LEGACY_FORM_FIELDS };
}
