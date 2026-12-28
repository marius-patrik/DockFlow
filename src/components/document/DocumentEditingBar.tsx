import type { Editor } from '@tiptap/react';
import { XIcon } from 'lucide-animated';
import { ArrowDown, ArrowUp, Eye, EyeOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  collectDocumentObjects,
  moveDocumentObject,
  selectAllObjects,
  selectDocumentObject,
  selectSimilarFormatting,
  toggleDocumentObjectHidden,
} from '@/components/document/document-editing';
import { HoverAnimatedIcon } from '@/components/pdf/animated-icon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { type AutoCorrectOptions, BUILTIN_AUTOTEXT } from '@/lib/document/autocorrect';

/**
 * Transient Editing bar (find-bar pattern, no in-panel toolbar):
 * AutoCorrect options + exceptions + replacements, AutoText gallery,
 * and the Selection pane (objects list, show/hide, reorder).
 */
interface Props {
  editor: Editor;
  options: AutoCorrectOptions;
  onOptions: (options: AutoCorrectOptions) => void;
  userAutoText: Record<string, string>;
  onUserAutoText: (entries: Record<string, string>) => void;
  onAutoFormat: () => void;
  onClose: () => void;
}

const TOGGLES: Array<{ key: keyof AutoCorrectOptions; labelKey: string; fallback: string }> = [
  {
    key: 'capitalizeSentences',
    labelKey: 'document.autoCorrectCapitalize',
    fallback: 'Capitalize first letter of sentences',
  },
  {
    key: 'capitalizeDays',
    labelKey: 'document.autoCorrectDays',
    fallback: 'Capitalize names of days',
  },
  {
    key: 'twoInitialCapitals',
    labelKey: 'document.autoCorrectTwoInitial',
    fallback: 'Correct TWo INitial capitals',
  },
  {
    key: 'accidentalCapsLock',
    labelKey: 'document.autoCorrectCapsLock',
    fallback: 'Correct accidental use of cAPS LOCK key',
  },
  {
    key: 'replaceTextAsYouType',
    labelKey: 'document.autoCorrectReplace',
    fallback: 'Replace text as you type',
  },
  {
    key: 'mathAutoCorrect',
    labelKey: 'document.autoCorrectMath',
    fallback: 'Math AutoCorrect (\\alpha, x^2)',
  },
];

export function DocumentEditingBar({
  editor,
  options,
  onOptions,
  userAutoText,
  onUserAutoText,
  onAutoFormat,
  onClose,
}: Props) {
  const { t } = useTranslation();
  const [, setTick] = useState(0);
  const [exceptionDraft, setExceptionDraft] = useState('');
  const [replaceFrom, setReplaceFrom] = useState('');
  const [replaceTo, setReplaceTo] = useState('');
  const [autoTextName, setAutoTextName] = useState('');

  useEffect(() => {
    const rerender = () => setTick((tick) => tick + 1);
    editor.on('transaction', rerender);
    return () => {
      editor.off('transaction', rerender);
    };
  }, [editor]);

  const objects = collectDocumentObjects(editor);
  const autoTextEntries = { ...BUILTIN_AUTOTEXT, ...userAutoText };

  const insertAutoText = (text: string) => {
    editor.chain().focus().insertContent(text).run();
  };

  return (
    <div className="flex max-h-72 shrink-0 flex-col gap-2 overflow-auto border-b border-border bg-(--shell-background) px-2 py-2 text-xs">
      <div className="flex items-center gap-2">
        <span className="font-medium">{t('document.editing', 'Editing')}</span>
        <Button
          size="sm"
          variant="ghost"
          className="h-6 px-1 text-xs"
          onClick={() => selectSimilarFormatting(editor)}
        >
          {t('document.selectSimilar', 'Select text with similar formatting')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-6 px-1 text-xs"
          onClick={() => selectAllObjects(editor)}
        >
          {t('document.selectObjects', 'Select objects')}
        </Button>
        <Button size="sm" variant="ghost" className="h-6 px-1 text-xs" onClick={onAutoFormat}>
          {t('document.autoFormatDocument', 'AutoFormat document')}
        </Button>
        <span className="text-muted-foreground">
          {t(
            'document.rectangularHint',
            'F8 extend selection · Alt+drag rectangular · F3 AutoText · F4 repeat',
          )}
        </span>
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

      <div className="flex flex-wrap gap-x-6 gap-y-2">
        <fieldset className="flex flex-col gap-1">
          <legend className="font-medium">{t('document.autoCorrect', 'AutoCorrect')}</legend>
          {TOGGLES.map(({ key, labelKey, fallback }) => (
            <label key={key} className="flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={options[key] === true}
                onChange={(event) => onOptions({ ...options, [key]: event.target.checked })}
              />
              {t(labelKey, fallback)}
            </label>
          ))}
        </fieldset>

        <div className="flex min-w-52 flex-col gap-1">
          <span className="font-medium">{t('document.exceptions', 'Exceptions')}</span>
          <div className="flex max-w-72 flex-wrap gap-1">
            {options.exceptions.map((exception) => (
              <button
                key={exception}
                type="button"
                className="cursor-pointer rounded-sm border border-border px-1"
                aria-label={`${t('document.remove', 'Remove')} ${exception}`}
                onClick={() =>
                  onOptions({
                    ...options,
                    exceptions: options.exceptions.filter((entry) => entry !== exception),
                  })
                }
              >
                {exception} ×
              </button>
            ))}
          </div>
          <div className="flex gap-1">
            <Input
              value={exceptionDraft}
              className="h-6 w-28 text-xs"
              placeholder="Dr."
              aria-label={t('document.exceptions', 'Exceptions')}
              onChange={(event) => setExceptionDraft(event.target.value)}
            />
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-1 text-xs"
              disabled={!exceptionDraft.trim()}
              onClick={() => {
                onOptions({
                  ...options,
                  exceptions: [...new Set([...options.exceptions, exceptionDraft.trim()])],
                });
                setExceptionDraft('');
              }}
            >
              {t('document.add', 'Add')}
            </Button>
          </div>
          <span className="font-medium">{t('document.replacements', 'Replace as you type')}</span>
          <div className="flex flex-wrap gap-1">
            {Object.entries(options.replacements).map(([from, to]) => (
              <button
                key={from}
                type="button"
                className="cursor-pointer rounded-sm border border-border px-1"
                aria-label={`${t('document.remove', 'Remove')} ${from}`}
                onClick={() => {
                  const replacements = { ...options.replacements };
                  delete replacements[from];
                  onOptions({ ...options, replacements });
                }}
              >
                {from} → {to} ×
              </button>
            ))}
          </div>
          <div className="flex gap-1">
            <Input
              value={replaceFrom}
              className="h-6 w-20 text-xs"
              aria-label={t('document.replaceFrom', 'Replace')}
              onChange={(event) => setReplaceFrom(event.target.value)}
            />
            <Input
              value={replaceTo}
              className="h-6 w-28 text-xs"
              aria-label={t('document.replaceWith', 'With')}
              onChange={(event) => setReplaceTo(event.target.value)}
            />
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-1 text-xs"
              disabled={!replaceFrom.trim() || !replaceTo}
              onClick={() => {
                onOptions({
                  ...options,
                  replacements: { ...options.replacements, [replaceFrom.trim()]: replaceTo },
                });
                setReplaceFrom('');
                setReplaceTo('');
              }}
            >
              {t('document.add', 'Add')}
            </Button>
          </div>
        </div>

        <div className="flex min-w-52 flex-col gap-1">
          <span className="font-medium">
            {t('document.autoText', 'AutoText / Building Blocks')}
          </span>
          <div className="flex max-w-80 flex-wrap gap-1">
            {Object.entries(autoTextEntries).map(([name, text]) => (
              <span key={name} className="inline-flex items-center gap-0.5">
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 px-1 text-xs"
                  onClick={() => insertAutoText(text)}
                >
                  {name}
                </Button>
                {name in userAutoText ? (
                  <button
                    type="button"
                    className="cursor-pointer px-0.5"
                    aria-label={`${t('document.remove', 'Remove')} ${name}`}
                    onClick={() => {
                      const entries = { ...userAutoText };
                      delete entries[name];
                      onUserAutoText(entries);
                    }}
                  >
                    ×
                  </button>
                ) : null}
              </span>
            ))}
          </div>
          <div className="flex gap-1">
            <Input
              value={autoTextName}
              className="h-6 w-32 text-xs"
              placeholder={t('document.autoTextName', 'Entry name…')}
              aria-label={t('document.autoTextName', 'Entry name…')}
              onChange={(event) => setAutoTextName(event.target.value)}
            />
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-1 text-xs"
              disabled={!autoTextName.trim() || editor.state.selection.empty}
              onClick={() => {
                const { from, to } = editor.state.selection;
                const text = editor.state.doc.textBetween(from, to, '\n');
                if (text) onUserAutoText({ ...userAutoText, [autoTextName.trim()]: text });
                setAutoTextName('');
              }}
            >
              {t('document.autoTextSaveSelection', 'Save selection')}
            </Button>
          </div>
        </div>

        <div className="flex min-w-52 flex-col gap-1">
          <span className="font-medium">{t('document.selectionPane', 'Selection pane')}</span>
          {objects.length === 0 ? (
            <span className="text-muted-foreground">
              {t('document.noObjects', 'No objects in this document.')}
            </span>
          ) : (
            objects.map((object) => (
              <div key={`${object.pos}-${object.type}`} className="flex items-center gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 flex-1 justify-start px-1 text-xs"
                  onClick={() => selectDocumentObject(editor, object)}
                >
                  {object.label}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="size-6 p-0"
                  aria-label={
                    object.hidden ? t('document.show', 'Show') : t('document.hide', 'Hide')
                  }
                  onClick={() => toggleDocumentObjectHidden(editor, object)}
                >
                  {object.hidden ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="size-6 p-0"
                  aria-label={t('document.moveUp', 'Move up')}
                  onClick={() => moveDocumentObject(editor, object, -1)}
                >
                  <ArrowUp className="size-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="size-6 p-0"
                  aria-label={t('document.moveDown', 'Move down')}
                  onClick={() => moveDocumentObject(editor, object, 1)}
                >
                  <ArrowDown className="size-3.5" />
                </Button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
