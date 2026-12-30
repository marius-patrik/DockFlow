import {
  CONTENT_CONTROL_KINDS,
  type ContentControl,
  type ContentControlKind,
  type ContentControlOption,
  MAX_CHILDREN,
  MAX_DEPTH,
  MAX_ITEMS,
  MAX_OPTIONS,
} from './content-controls';
import { nextControlId } from './content-controls-next-control-id';
import { str } from './content-controls-str';
import { normalizeXmlMappingPath } from './normalize-xml-mapping-path';

const bool = (v: unknown): boolean => v === true;

const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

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
