import {
  EDITOR_ENCODINGS,
  EDITOR_LANGUAGES,
  type EditorEncoding,
  encodingLabel,
  languageDisplayName,
} from '@dockflow/lib/editor-status';
import { updateSettingsValues } from '@dockflow/lib/settings';
import type { ToolbarStatusItem } from '@dockflow/lib/toolbar';
import { convertEol } from '@dockflow/plugin-code/functions/convert-eol';
import { convertIndentation } from '@dockflow/plugin-code/functions/convert-indentation';
import { detectEol } from '@dockflow/plugin-code/functions/detect-eol';
import { indentationLabel } from '@dockflow/plugin-code/functions/indentation-label';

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
