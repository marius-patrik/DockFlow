import {
  EDITOR_ENCODINGS,
  EDITOR_LANGUAGES,
  type EditorEncoding,
  encodingLabel,
  languageDisplayName,
} from '@dockflow/lib/editor-status';
import { updateSettingsValues } from '@dockflow/lib/settings';
import type { ToolbarStatusItem } from '@dockflow/lib/toolbar';

/**
 * Indentation/EOL helpers for the status-bar pickers, restored from
 * origin/dev `packages/client/src/lib/editor-status.ts` (the lib
 * projection dropped them); the picker below is restored from
 * origin/dev `packages/client/src/components/editor-status-items.ts`,
 * which vanished from the client in the plugin extraction.
 */
export function indentationLabel(tabSize: number, insertSpaces = true): string {
  return insertSpaces ? `Spaces: ${tabSize}` : `Tab Size: ${tabSize}`;
}

/**
 * Convert leading indentation between tabs and spaces (the indentation
 * picker's Convert actions). Only the leading whitespace run of each
 * line changes; line endings and interior whitespace are preserved.
 * Spaces-to-tabs groups full tab-size runs, keeping any remainder.
 */
export function convertIndentation(
  content: string,
  to: 'spaces' | 'tabs',
  tabSize: number,
): string {
  const size = Math.min(8, Math.max(1, Math.round(tabSize) || 2));
  return content
    .split('\n')
    .map((line) => {
      const match = /^[ \t]+/.exec(line);
      if (!match) return line;
      const indent = match[0];
      const rest = line.slice(indent.length);
      if (to === 'spaces') {
        return indent.replace(/\t/g, ' '.repeat(size)) + rest;
      }
      const width = indent.replace(/\t/g, ' '.repeat(size)).length;
      return '\t'.repeat(Math.floor(width / size)) + ' '.repeat(width % size) + rest;
    })
    .join('\n');
}

export type Eol = 'LF' | 'CRLF';

/** Dominant line ending; LF when the buffer has no newline yet. */
export function detectEol(content: string): Eol {
  const crlf = content.split('\r\n').length - 1;
  const lf = content.split('\n').length - 1 - crlf;
  return crlf > lf ? 'CRLF' : 'LF';
}

export function convertEol(content: string, eol: Eol): string {
  const normalized = content.replace(/\r\n/g, '\n');
  return eol === 'CRLF' ? normalized.replace(/\n/g, '\r\n') : normalized;
}

/**
 * Editor status-bar items with picker menus (VS Code parity slice 6):
 * indentation (spaces/tabs + size + convert), encoding (reopen/save),
 * end-of-line, and language mode (per-file override). General toolbar
 * status contributions — any profile placing panel-status gets them.
 */
export interface EditorStatusItemsInput {
  path: string;
  content: string;
  readonly: boolean;
  tabSize: number;
  insertSpaces: boolean;
  fileEncoding: EditorEncoding;
  detectedLanguage: string;
  editorLanguage: string;
  languageOverrides: Record<string, string>;
  setDraft: (content: string | null) => void;
  setReopenEncoding: (encoding: EditorEncoding | null) => void;
  setSaveEncoding: (encoding: EditorEncoding | null) => void;
}

export function buildEditorStatusItems(input: EditorStatusItemsInput): ToolbarStatusItem[] {
  const {
    path,
    content,
    readonly,
    tabSize,
    insertSpaces,
    fileEncoding,
    detectedLanguage,
    editorLanguage,
    languageOverrides,
    setDraft,
    setReopenEncoding,
    setSaveEncoding,
  } = input;
  return [
    {
      id: 'editor.indentation',
      priority: 30,
      label: indentationLabel(tabSize, insertSpaces),
      tooltip: 'Select Indentation',
      menu: [
        ...[2, 4, 8].map((size) => ({
          id: `editor.indentation.spaces-${size}`,
          label: `Indent Using Spaces: ${size}`,
          checked: insertSpaces && tabSize === size,
          onSelect: () =>
            updateSettingsValues({ 'editor.insertSpaces': true, 'editor.tabSize': size }),
        })),
        ...[2, 4, 8].map((size) => ({
          id: `editor.indentation.tabs-${size}`,
          label: `Indent Using Tabs: ${size}`,
          checked: !insertSpaces && tabSize === size,
          onSelect: () =>
            updateSettingsValues({ 'editor.insertSpaces': false, 'editor.tabSize': size }),
        })),
        {
          id: 'editor.indentation.convert-spaces',
          label: 'Convert Indentation to Spaces',
          separatorBefore: true,
          disabled: readonly,
          onSelect: () => setDraft(convertIndentation(content, 'spaces', tabSize)),
        },
        {
          id: 'editor.indentation.convert-tabs',
          label: 'Convert Indentation to Tabs',
          disabled: readonly,
          onSelect: () => setDraft(convertIndentation(content, 'tabs', tabSize)),
        },
      ],
    },
    {
      id: 'editor.encoding',
      priority: 20,
      label: encodingLabel(fileEncoding),
      tooltip: 'Select Encoding',
      menu: [
        { id: 'editor.encoding.reopen-header', label: 'Reopen with Encoding', disabled: true },
        ...EDITOR_ENCODINGS.map((entry) => ({
          id: `editor.encoding.reopen-${entry.id}`,
          label: entry.label,
          checked: fileEncoding === entry.id,
          onSelect: () => {
            setSaveEncoding(null);
            setDraft(null);
            setReopenEncoding(entry.id);
          },
        })),
        {
          id: 'editor.encoding.save-header',
          label: 'Save with Encoding',
          disabled: true,
          separatorBefore: true,
        },
        ...EDITOR_ENCODINGS.map((entry) => ({
          id: `editor.encoding.save-${entry.id}`,
          label: entry.label,
          checked: fileEncoding === entry.id,
          disabled: readonly,
          onSelect: () => setSaveEncoding(entry.id),
        })),
      ],
    },
    {
      id: 'editor.eol',
      priority: 10,
      label: detectEol(content),
      tooltip: 'Select End of Line Sequence',
      menu: (['LF', 'CRLF'] as const).map((eol) => ({
        id: `editor.eol.${eol.toLowerCase()}`,
        label: eol,
        checked: detectEol(content) === eol,
        disabled: readonly,
        onSelect: () => setDraft(convertEol(content, eol)),
      })),
    },
    {
      id: 'editor.language',
      priority: 60,
      label: languageDisplayName(editorLanguage),
      tooltip: 'Select Language Mode',
      menu: [
        {
          id: 'editor.language.auto',
          label: `Auto Detect (${languageDisplayName(detectedLanguage)})`,
          checked: !(path in languageOverrides),
          onSelect: () => {
            const next = { ...languageOverrides };
            delete next[path];
            updateSettingsValues({ 'editor.languageOverrides': next });
          },
        },
        ...EDITOR_LANGUAGES.map((language) => ({
          id: `editor.language.${language}`,
          label: languageDisplayName(language),
          checked: languageOverrides[path] === language,
          onSelect: () =>
            updateSettingsValues({
              'editor.languageOverrides': { ...languageOverrides, [path]: language },
            }),
        })),
      ],
    },
  ];
}
