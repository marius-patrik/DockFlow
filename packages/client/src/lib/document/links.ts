export const HYPERLINK_KINDS = ['web', 'email', 'file', 'place'] as const;

export type HyperlinkKind = (typeof HYPERLINK_KINDS)[number];

export const TARGET_FRAMES = ['_self', '_blank', '_parent', '_top'] as const;

export interface HyperlinkInput {
  kind?: HyperlinkKind | undefined;
  address: string;
  displayText?: string | undefined;
  tooltip?: string | undefined;
  targetFrame?: string | undefined;
  subject?: string | undefined;
}

export interface NormalizedHyperlink {
  ok: boolean;
  kind: HyperlinkKind;
  href: string;
  displayText: string;
  tooltip: string | null;
  target: string | null;
  error: string | null;
}

export const SAFE_SCHEMES = ['http:', 'https:', 'ftp:', 'mailto:', 'file:'];

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const BOOKMARK_NAME_MAX = 40;

export interface BookmarkEntry {
  name: string;
  hidden: boolean;
  /** Document order of the bookmark node (0-based among all nodes). */
  order: number;
}

export interface HeadingEntry {
  level: number;
  text: string;
  slug: string;
  order: number;
}

export interface WalkState {
  order: number;
}

export interface HyperlinkEntry {
  href: string;
  kind: HyperlinkKind;
  text: string;
  tooltip: string | null;
  target: string | null;
  order: number;
}

export const CROSS_REFERENCE_TYPES = [
  'heading',
  'bookmark',
  'footnote',
  'endnote',
  'equation',
  'figure',
  'table',
  'caption',
  'numbered-item',
] as const;

export type CrossReferenceType = (typeof CROSS_REFERENCE_TYPES)[number];

export interface CrossReferenceTarget {
  /** Anchor id the inserted hyperlink points at (`#id`). */
  id: string;
  type: CrossReferenceType;
  /** Word label, e.g. "Figure 2" or the heading text. */
  label: string;
  text: string;
  number: number | null;
  order: number;
}

export const NUMBERED_LABELS: Partial<Record<CrossReferenceType, string>> = {
  footnote: 'Footnote',
  endnote: 'Endnote',
  equation: 'Equation',
  figure: 'Figure',
  table: 'Table',
};

export const CROSS_REFERENCE_MODES = ['full', 'label-number', 'text-only', 'above-below'] as const;

export type CrossReferenceMode = (typeof CROSS_REFERENCE_MODES)[number];
