import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import type { Editor } from '@tiptap/react';
import { XIcon } from 'lucide-animated';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import {
  collectFields,
  defaultFieldInstruction,
  evaluateField,
  FIELD_CATALOGUE,
  FIELD_CATEGORIES,
  type FieldCategory,
  type FieldContext,
  updateAllFields,
} from '../../functions/fields';
import { HoverAnimatedIcon } from '../pdf/animated-icon';

export const FIELDS_SETTINGS_KEY = 'dockflow-document-fields';

export interface FieldsSettings {
  shading: 'always' | 'never' | 'selected';
  showCodes: boolean;
  updateBeforePrint: boolean;
}

export function loadFieldsSettings(): FieldsSettings {
  try {
    const raw = JSON.parse(
      readScopedMirror(FIELDS_SETTINGS_KEY) ?? '{}',
    ) as Partial<FieldsSettings>;
    return {
      shading: raw.shading === 'never' || raw.shading === 'selected' ? raw.shading : 'always',
      showCodes: raw.showCodes === true,
      updateBeforePrint: raw.updateBeforePrint !== false,
    };
  } catch (error) {
    ignoreCaughtError(
      'read document fields settings',
      error,
      'unreadable fields settings read as the defaults',
    );
    return { shading: 'always', showCodes: false, updateBeforePrint: true };
  }
}

export function saveFieldsSettings(settings: FieldsSettings) {
  writeScopedMirror(FIELDS_SETTINGS_KEY, JSON.stringify(settings));
}

/** Evaluation context from the live editor: counts, bookmarks, headings. */
export function fieldContextFromEditor(editor: Editor): FieldContext {
  const text = editor.state.doc.textContent;
  const bookmarks: FieldContext['bookmarks'] = {};
  const styleRefs: Record<string, string> = {};
  editor.state.doc.descendants((node) => {
    if (node.type.name === 'bookmark' && node.attrs.name) {
      bookmarks[String(node.attrs.name)] = { text: String(node.attrs.name), page: 1 };
    }
    if (node.type.name === 'heading') {
      styleRefs[`Heading ${node.attrs.level ?? 1}`] = node.textContent;
    }
    return true;
  });
  return {
    now: new Date().toISOString(),
    counts: {
      words: text.trim() ? text.trim().split(/\s+/).length : 0,
      chars: text.length,
      pages: 1,
      sectionPages: 1,
    },
    page: 1,
    section: 1,
    bookmarks,
    styleRefs,
    properties: { filename: 'Untitled.docx', revNum: 1 },
    seqCounters: {},
  };
}

function fieldPositions(editor: Editor): number[] {
  const positions: number[] = [];
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'field') positions.push(pos);
    return true;
  });
  return positions;
}

export function applyFieldDisplay(editor: Editor, settings: FieldsSettings) {
  const dom = editor.view.dom;
  dom.classList.toggle('field-codes', settings.showCodes);
  dom.classList.toggle('field-shading-always', settings.shading === 'always');
  dom.classList.toggle('field-shading-never', settings.shading === 'never');
  dom.classList.toggle('field-shading-selected', settings.shading === 'selected');
}

export function updateAllEditorFields(editor: Editor) {
  const selection = editor.state.selection.from;
  const { doc } = updateAllFields(editor.getJSON(), fieldContextFromEditor(editor));
  editor.commands.setContent(doc as never);
  editor.chain().focus().setTextSelection(Math.min(selection, editor.state.doc.content.size)).run();
}

export function navigateField(editor: Editor, direction: 1 | -1) {
  const positions = fieldPositions(editor);
  if (!positions.length) return;
  const from = editor.state.selection.from;
  const target =
    direction === 1
      ? (positions.find((pos) => pos > from) ?? positions[0])
      : ([...positions].reverse().find((pos) => pos < from) ?? positions[positions.length - 1]);
  if (target !== undefined) editor.chain().focus().setNodeSelection(target).scrollIntoView().run();
}

export function setSelectedFieldLocked(editor: Editor, locked: boolean) {
  const { selection } = editor.state;
  const node = editor.state.doc.nodeAt(selection.from);
  if (node?.type.name !== 'field') return;
  editor.chain().focus().updateAttributes('field', { locked }).run();
}

export function unlinkSelectedField(editor: Editor) {
  const { selection } = editor.state;
  const node = editor.state.doc.nodeAt(selection.from);
  if (node?.type.name !== 'field') return;
  editor
    .chain()
    .focus()
    .insertContentAt(
      { from: selection.from, to: selection.from + node.nodeSize },
      { type: 'text', text: String(node.attrs.result ?? '') || ' ' },
    )
    .run();
}

/**
 * Fields bar (Word §11): field dialog (category + field picker),
 * instruction editor with live preview, insert/update/toggle-codes/
 * shading/lock/unlock/unlink/previous/next.
 */
export function DocumentFieldsBar({
  editor,
  settings,
  onSettings,
  onClose,
}: {
  editor: Editor;
  settings: FieldsSettings;
  onSettings: (settings: FieldsSettings) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [category, setCategory] = useState<FieldCategory>('date-time');
  const [instruction, setInstruction] = useState(defaultFieldInstruction('DATE'));
  const [version, setVersion] = useState(0);
  const fields = useMemo(
    () => FIELD_CATALOGUE.filter((field) => field.category === category),
    [category],
  );
  const preview = useMemo(
    () => evaluateField(instruction, fieldContextFromEditor(editor)),
    [editor, instruction],
  );
  const inDocument = useMemo(
    () => (version >= 0 ? collectFields(editor.getJSON()) : []),
    [editor, version],
  );
  const set = (patch: Partial<FieldsSettings>) => {
    const next = { ...settings, ...patch };
    onSettings(next);
    saveFieldsSettings(next);
    applyFieldDisplay(editor, next);
  };

  const insert = () => {
    const result = evaluateField(instruction, fieldContextFromEditor(editor));
    editor
      .chain()
      .focus()
      .insertContent({ type: 'field', attrs: { instruction, result, locked: false } })
      .run();
    setVersion((v) => v + 1);
  };

  const loadSelected = () => {
    const node = editor.state.doc.nodeAt(editor.state.selection.from);
    if (node?.type.name === 'field') setInstruction(String(node.attrs.instruction ?? ''));
  };

  const applyToSelected = () => {
    const node = editor.state.doc.nodeAt(editor.state.selection.from);
    if (node?.type.name !== 'field') return;
    const result = evaluateField(instruction, fieldContextFromEditor(editor));
    editor.chain().focus().updateAttributes('field', { instruction, result }).run();
    setVersion((v) => v + 1);
  };

  return (
    <div className="flex max-h-72 shrink-0 flex-col gap-2 overflow-auto border-b border-border bg-(--shell-background) px-2 py-2">
      <div className="flex flex-wrap items-center gap-1">
        <span className="text-xs font-medium">{t('document.fields', 'Fields')}</span>
        <select
          aria-label={t('document.fieldCategory', 'Category')}
          className="h-6 rounded border border-border bg-transparent px-1 text-xs"
          value={category}
          onChange={(event) => setCategory(event.target.value as FieldCategory)}
        >
          {FIELD_CATEGORIES.map((item) => (
            <option key={item} value={item}>
              {t(`document.fieldCategoryName.${item}`, item)}
            </option>
          ))}
        </select>
        <select
          aria-label={t('document.fieldName', 'Field name')}
          className="h-6 rounded border border-border bg-transparent px-1 text-xs"
          value=""
          onChange={(event) => setInstruction(defaultFieldInstruction(event.target.value))}
        >
          <option value="" disabled>
            {t('document.fieldName', 'Field name')}
          </option>
          {fields.map((field) => (
            <option key={field.name} value={field.name}>
              {field.name} — {field.description}
              {field.status !== 'supported' ? ` (${field.status})` : ''}
            </option>
          ))}
        </select>
        <Input
          value={instruction}
          aria-label={t('document.fieldInstruction', 'Field instruction')}
          className="h-6 w-72 font-mono text-xs"
          onChange={(event) => setInstruction(event.target.value)}
        />
        <span className="text-xs text-muted-foreground">
          {t('document.fieldPreview', 'Preview')}: {preview || '∅'}
        </span>
        <Button size="sm" className="h-6 px-2 text-xs" onClick={insert}>
          {t('document.fieldInsert', 'Insert field')}
        </Button>
        <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={loadSelected}>
          {t('document.fieldLoadSelected', 'Load selected')}
        </Button>
        <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={applyToSelected}>
          {t('document.fieldApplySelected', 'Apply to selected')}
        </Button>
        <span className="flex-1" />
        <Button
          size="sm"
          variant="ghost"
          className="size-7 p-0"
          aria-label={t('document.close', 'Close')}
          onClick={onClose}
        >
          <HoverAnimatedIcon icon={XIcon} className="size-4" />
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <Button
          size="sm"
          variant="ghost"
          className="h-6 px-2 text-xs"
          onClick={() => {
            updateAllEditorFields(editor);
            setVersion((v) => v + 1);
          }}
        >
          {t('document.fieldUpdateAll', 'Update all fields')} (F9)
        </Button>
        <Button
          size="sm"
          variant={settings.showCodes ? 'secondary' : 'ghost'}
          className="h-6 px-2 text-xs"
          onClick={() => set({ showCodes: !settings.showCodes })}
        >
          {t('document.fieldToggleCodes', 'Field codes')} (Alt+F9)
        </Button>
        <select
          aria-label={t('document.fieldShading', 'Field shading')}
          className="h-6 rounded border border-border bg-transparent px-1 text-xs"
          value={settings.shading}
          onChange={(event) => set({ shading: event.target.value as FieldsSettings['shading'] })}
        >
          <option value="always">{t('document.fieldShadingAlways', 'Shade always')}</option>
          <option value="selected">
            {t('document.fieldShadingSelected', 'Shade when selected')}
          </option>
          <option value="never">{t('document.fieldShadingNever', 'Never shade')}</option>
        </select>
        <label className="flex items-center gap-1 text-xs">
          <input
            type="checkbox"
            checked={settings.updateBeforePrint}
            onChange={(event) => set({ updateBeforePrint: event.target.checked })}
          />
          {t('document.fieldUpdateBeforePrint', 'Update fields before printing')}
        </label>
        <Button
          size="sm"
          variant="ghost"
          className="h-6 px-2 text-xs"
          onClick={() => navigateField(editor, -1)}
        >
          {t('document.fieldPrevious', 'Previous field')} (Shift+F11)
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-6 px-2 text-xs"
          onClick={() => navigateField(editor, 1)}
        >
          {t('document.fieldNext', 'Next field')} (F11)
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-6 px-2 text-xs"
          onClick={() => setSelectedFieldLocked(editor, true)}
        >
          {t('document.fieldLock', 'Lock')} (Ctrl+F11)
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-6 px-2 text-xs"
          onClick={() => setSelectedFieldLocked(editor, false)}
        >
          {t('document.fieldUnlock', 'Unlock')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-6 px-2 text-xs"
          onClick={() => {
            unlinkSelectedField(editor);
            setVersion((v) => v + 1);
          }}
        >
          {t('document.fieldUnlink', 'Unlink')} (Ctrl+Shift+F9)
        </Button>
        <span className="text-xs text-muted-foreground">
          {inDocument.length} {t('document.fieldsInDocument', 'fields in document')}
        </span>
      </div>
    </div>
  );
}
