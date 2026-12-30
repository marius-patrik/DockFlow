export type PasteFormat =
  'formatted-text' | 'unformatted-text' | 'html' | 'rtf' | 'picture' | 'linked-object';

export type PasteOption = 'keep-source' | 'merge-formatting' | 'text-only';

export interface PasteRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
}

export interface PastePayload {
  text?: string;
  html?: string;
  rtf?: string;
  /** Image data URL / file name for picture paste. */
  picture?: string;
  /** Source reference for a linked object. */
  linkedObject?: string;
}

export interface PasteResult {
  format: PasteFormat;
  option: PasteOption;
  runs: PasteRun[];
  /** Picture / linked-object descriptor when format carries one. */
  object?: { kind: 'picture' | 'linked-object'; reference: string };
  /** Named refusal when the payload cannot supply the format. */
  refusal?: string;
}

export const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

/** Default paste behaviour per source context (Word Options > Advanced). */
export interface PasteDefaults {
  withinDocument: PasteOption;
  betweenDocuments: PasteOption;
  fromOtherPrograms: PasteOption;
}

export const DEFAULT_PASTE_DEFAULTS: PasteDefaults = {
  withinDocument: 'keep-source',
  betweenDocuments: 'keep-source',
  fromOtherPrograms: 'keep-source',
};

export const PASTE_OPTIONS: readonly PasteOption[] = [
  'keep-source',
  'merge-formatting',
  'text-only',
];

export interface ClipboardItem {
  id: string;
  text: string;
  source?: string;
}

export interface ClipboardCollection {
  items: ClipboardItem[];
  /** Adjustable cap; Word collects up to 24 items. */
  maxItems: number;
}
