import type { ParagraphFormat } from '@dockflow/lib/document/paragraph-format';
import type { StyleCharacter, StyleTextAlign } from '@dockflow/lib/document/styles/document-styles';
import type { PartialUndefined } from '@dockflow/lib/omit-undefined';

export interface StyleDocNode {
  type?: string | undefined;
  attrs?: Record<string, unknown>;
  marks?: Array<{ type?: string | undefined; attrs?: Record<string, unknown> }>;
  content?: StyleDocNode[];
}

export const SHORTCUT_RE =
  /^(Mod|Ctrl|Cmd|Meta|Alt|Shift)(-(Mod|Ctrl|Cmd|Meta|Alt|Shift))*-[A-Za-z0-9]$/;

/** Formatting captured from the editor selection (create/update style). */
export interface CapturedFormatting {
  paragraphStyleId: string;
  characterStyleId: string | null;
  textAlign: StyleTextAlign | null;
  paragraph: PartialUndefined<ParagraphFormat>;
  character: Partial<StyleCharacter>;
}

export interface StyleShortcutEvent {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}
