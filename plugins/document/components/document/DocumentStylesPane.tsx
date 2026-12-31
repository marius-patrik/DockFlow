import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { OptionalNumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { Label } from '@dockflow/lib/components/ui/label';
import { collectFormErrors } from '@dockflow/lib/form-errors/collect-form-errors';
import { firstFormErrorFieldId } from '@dockflow/lib/form-errors/first-form-error-field-id';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { applyStyleSet } from '../../functions/style-sets/apply-style-set';
import { BUILTIN_STYLE_SETS } from '../../functions/style-sets/builtin-style-sets';
import { resetToStyleSet } from '../../functions/style-sets/reset-to-style-set';
import { saveAsStyleSet } from '../../functions/style-sets/save-as-style-set';
import type { DocumentStyleSet } from '../../functions/style-sets/style-set-types';
import { visibleStyles } from '../../functions/style-sets/visible-styles';
import {
  type CapturedFormatting,
  characterStyleCss,
  type DocumentStyle,
  type DocumentStyleKind,
  documentStyle,
  exportStylesJson,
  importStylesJson,
  mergeImportedStyles,
  normalizeCustomStyles,
  paragraphStyleCss,
  resolveDocumentStyle,
  styleCatalogue,
  styleDescription,
  styleFromSelection,
  styleUpdatedFromSelection,
} from '../../functions/styles';

/**
 * Styles pane (Word Home > Styles): gallery list with preview,
 * style inspector / reveal-formatting readout, create-from-selection,
 * modify, update-to-match, manage (order, restrict, reset) and the
 * Organizer (export/import style sets as JSON). Definitions are
 * document data owned by the panel; this pane edits them through
 * the pure engine in lib/document/styles.
 */

interface Props {
  customStyles: DocumentStyle[];
  onCustomStylesChange: (styles: DocumentStyle[]) => void;
  stylesInUse: Set<string>;
  currentStyleId: string;
  onApplyStyle: (styleId: string, kind: DocumentStyleKind) => void;
  captured: CapturedFormatting | null;
  /** User-saved style sets + active set (§13), persisted with the document. */
  savedStyleSets: DocumentStyleSet[];
  activeStyleSetId: string | null;
  onStyleSetStateChange: (sets: DocumentStyleSet[], activeId: string | null) => void;
  onClearDirectFormatting: () => void;
  onClearStyleKeepingDirect: () => void;
  onInsertStyleSeparator: () => void;
}

function cssTextToStyleObject(css: string): Record<string, string> {
  return Object.fromEntries(
    css
      .split(';')
      .map((part) => part.split(':').map((piece) => piece.trim()))
      .filter((pair): pair is [string, string] => {
        const [name, value] = pair;
        return Boolean(name && value && !value.includes('!important'));
      })
      .map(([name, value]) => [
        name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase()),
        value,
      ]),
  );
}

const selectClass = 'h-7 w-full rounded-md border border-input bg-transparent px-1 text-xs';
const labelClass = 'text-caption';

export function DocumentStylesPane({
  customStyles,
  onCustomStylesChange,
  stylesInUse,
  currentStyleId,
  onApplyStyle,
  captured,
  savedStyleSets,
  activeStyleSetId,
  onStyleSetStateChange,
  onClearDirectFormatting,
  onClearStyleKeepingDirect,
  onInsertStyleSeparator,
}: Props) {
  const { t } = useTranslation();
  const [styleFilter, setStyleFilter] = useState<'recommended' | 'all' | 'in-use'>('recommended');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newKind, setNewKind] = useState<DocumentStyleKind>('paragraph');
  const [newSetName, setNewSetName] = useState('');
  const [createSubmitted, setCreateSubmitted] = useState(false);
  const [setSubmitted, setSetSubmitted] = useState(false);
  const setErrors = setSubmitted
    ? collectFormErrors([
        {
          fieldId: 'document-new-style-set-name',
          label: t('document.newStyleSetName', 'New style set name'),
          message: newSetName.trim() ? null : t('formFieldRequired'),
        },
      ])
    : [];
  const submitStyleSet = () => {
    setSetSubmitted(true);
    if (!newSetName.trim()) {
      focusFormField('document-new-style-set-name');
      return;
    }
    const set = saveAsStyleSet(newSetName, customStyles, Math.random().toString(36).slice(2, 8));
    onStyleSetStateChange([...savedStyleSets, set], set.id);
    setNewSetName('');
    setSetSubmitted(false);
  };
  const createErrors = createSubmitted
    ? collectFormErrors([
        {
          fieldId: 'document-new-style-name',
          label: t('document.styleName', 'Style name'),
          message: !newName.trim()
            ? t('formFieldRequired')
            : captured
              ? null
              : t(
                  'document.createStyleNoSelection',
                  'Select formatted text first — there is no formatting to capture yet.',
                ),
        },
      ])
    : [];
  const importRef = useRef<HTMLInputElement | null>(null);
  const catalogue = styleCatalogue(customStyles);
  const editing = editingId ? documentStyle(editingId, catalogue) : null;
  const currentResolved = resolveDocumentStyle(currentStyleId, catalogue);
  const characterResolved = captured?.characterStyleId
    ? resolveDocumentStyle(captured.characterStyleId, catalogue)
    : null;

  const upsert = (style: DocumentStyle) => {
    const rest = customStyles.filter((entry) => entry.id !== style.id);
    onCustomStylesChange(normalizeCustomStyles([...rest, { ...style, custom: true }]));
  };
  const patch = (style: DocumentStyle, changes: Partial<DocumentStyle>) =>
    upsert({ ...style, ...changes });
  const remove = (styleId: string) =>
    onCustomStylesChange(customStyles.filter((entry) => entry.id !== styleId));

  const visible = visibleStyles(catalogue, styleFilter, stylesInUse);
  const allSets = [...BUILTIN_STYLE_SETS, ...savedStyleSets];

  const directLines: string[] = [];
  if (captured) {
    const paragraphKeys = Object.keys(captured.paragraph);
    if (paragraphKeys.length) directLines.push(`Paragraph direct: ${paragraphKeys.join(', ')}`);
    const characterKeys = Object.keys(captured.character).filter((key) => key !== 'format');
    const formatKeys = Object.keys(captured.character.format ?? {});
    const all = [...characterKeys, ...formatKeys];
    if (all.length) directLines.push(`Character direct: ${all.join(', ')}`);
    if (captured.textAlign) directLines.push(`Alignment: ${captured.textAlign}`);
  }

  const downloadStyles = () => {
    const blob = new Blob([exportStylesJson(customStyles)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'document-styles.json';
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid gap-2 p-1">
      {/* Style inspector / reveal formatting (Shift+F1). */}
      <div className="grid gap-0.5 rounded-md border border-border p-2 text-caption">
        <span className="font-medium">
          {t('document.styleInspector', 'Style inspector')}
          {currentResolved ? `: ${currentResolved.style.name}` : ''}
        </span>
        {currentResolved
          ? styleDescription(currentResolved).map((line) => (
              <span key={line} className="opacity-70">
                {line}
              </span>
            ))
          : null}
        {characterResolved ? (
          <span className="opacity-70">
            {t('document.characterStyle', 'Character')}: {characterResolved.style.name}
            {styleDescription(characterResolved).length
              ? ` — ${styleDescription(characterResolved).join('; ')}`
              : ''}
          </span>
        ) : null}
        {directLines.map((line) => (
          <span key={line} className="opacity-70">
            {line}
          </span>
        ))}
        {!directLines.length ? (
          <span className="opacity-50">
            {t('document.noDirectFormatting', 'No direct formatting at the cursor.')}
          </span>
        ) : null}
      </div>

      {/* Style sets gallery (Word Design > Style Set). */}
      <div className="grid gap-1.5 rounded-md border border-border p-2">
        <span className="text-caption font-medium">{t('document.styleSets', 'Style sets')}</span>
        <div className="grid grid-cols-2 gap-1">
          {allSets.map((set) => {
            const previewCatalogue = styleCatalogue(applyStyleSet([], set));
            const headingCss = paragraphStyleCss('heading-1', previewCatalogue);
            const normalCss = paragraphStyleCss('normal', previewCatalogue);
            return (
              <div
                key={set.id}
                className={`grid gap-0.5 rounded-md border p-1.5 ${
                  activeStyleSetId === set.id ? 'border-(--shell-accent)' : 'border-border'
                }`}
              >
                <span
                  className="truncate text-sm leading-compact"
                  style={cssTextToStyleObject(
                    [headingCss, 'font-size: 13pt', 'margin: 0'].join('; '),
                  )}
                >
                  {set.name}
                </span>
                <span
                  className="truncate text-mini leading-compact opacity-70"
                  style={cssTextToStyleObject(
                    [normalCss, 'font-size: 9pt', 'margin: 0'].join('; '),
                  )}
                >
                  {set.description || t('document.styleSetCustom', 'Saved style set')}
                </span>
                <span className="flex gap-1">
                  <Button
                    size="sm"
                    variant={activeStyleSetId === set.id ? 'secondary' : 'ghost'}
                    className="h-6 flex-1 px-1 text-mini"
                    onClick={() => {
                      onCustomStylesChange(applyStyleSet(customStyles, set));
                      onStyleSetStateChange(savedStyleSets, set.id);
                    }}
                  >
                    {t('document.applyStyleSet', 'Apply')}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-6 flex-1 px-1 text-mini"
                    onClick={() => {
                      onCustomStylesChange(resetToStyleSet(set));
                      onStyleSetStateChange(savedStyleSets, set.id);
                    }}
                  >
                    {t('document.resetToStyleSet', 'Reset')}
                  </Button>
                </span>
              </div>
            );
          })}
        </div>
        <FormErrorSummary errors={setErrors} />
        <div className="flex items-end gap-1">
          <div className="grid min-w-0 flex-1 gap-1">
            <label htmlFor="document-new-style-set-name" className="text-xs font-medium">
              {t('document.newStyleSetName', 'New style set name')}
              <RequiredMark />
            </label>
            <Input
              id="document-new-style-set-name"
              value={newSetName}
              aria-required
              aria-invalid={setErrors.length > 0 || undefined}
              aria-describedby={
                setErrors.length > 0 ? 'document-new-style-set-name-error' : undefined
              }
              className="h-7 min-w-0 text-xs"
              placeholder={t('document.newStyleSetName', 'New style set name')}
              onChange={(event) => setNewSetName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') submitStyleSet();
              }}
            />
            {setErrors[0] ? (
              <p id="document-new-style-set-name-error" className="text-xs text-destructive">
                {setErrors[0].message}
              </p>
            ) : null}
          </div>
          <Button
            size="sm"
            variant="secondary"
            className="h-7 shrink-0 text-xs"
            onClick={submitStyleSet}
          >
            {t('document.saveAsStyleSet', 'Save as set')}
          </Button>
        </div>
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            variant="ghost"
            className="h-6 px-1 text-mini"
            onClick={onClearDirectFormatting}
          >
            {t('document.clearDirectFormatting', 'Clear direct formatting')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-6 px-1 text-mini"
            onClick={onClearStyleKeepingDirect}
          >
            {t('document.clearStyleKeepDirect', 'Clear style, keep direct')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-6 px-1 text-mini"
            onClick={onInsertStyleSeparator}
          >
            {t('document.styleSeparator', 'Style separator')}
          </Button>
        </div>
      </div>

      <ChoiceSelect
        className={selectClass}
        value={styleFilter}
        aria-label={t('document.styleFilter', 'Show styles')}
        onValueChange={(event) => setStyleFilter(event as 'recommended' | 'all' | 'in-use')}
      >
        <option value="recommended">{t('document.stylesRecommended', 'Recommended')}</option>
        <option value="all">{t('document.stylesAll', 'All styles')}</option>
        <option value="in-use">{t('document.stylesInUse', 'In use')}</option>
      </ChoiceSelect>

      <div className="grid gap-0.5">
        {visible.map((style) => {
          const resolved = resolveDocumentStyle(style.id, catalogue);
          const sizePt = resolved?.character.format.fontSizePt ?? null;
          const previewCss = [
            style.kind === 'paragraph'
              ? paragraphStyleCss(style.id, catalogue)
              : characterStyleCss(style.id, catalogue),
            sizePt && sizePt > 15 ? 'font-size: 15pt' : '',
            'margin: 0',
          ]
            .filter(Boolean)
            .join('; ');
          return (
            <div
              key={style.id}
              className={`flex w-full items-baseline gap-1 rounded-md px-1 py-0.5 hover:bg-(--shell-accent) hover:text-(--shell-accent-foreground) ${
                style.id === currentStyleId ? 'bg-(--shell-accent)' : ''
              } ${style.hidden ? 'opacity-50' : ''}`}
            >
              <Button
                variant="plain"
                size="none"
                type="button"
                className="flex min-w-0 flex-1 items-baseline gap-2 px-1 py-0.5 text-start"
                onClick={() => onApplyStyle(style.id, style.kind)}
              >
                <span className="min-w-0 flex-1 truncate" style={cssTextToStyleObject(previewCss)}>
                  {style.name}
                  {style.custom ? ' *' : ''}
                </span>
                <span className="shrink-0 text-mini opacity-50">
                  {style.kind === 'paragraph' ? '¶' : 'a'}
                  {style.linkedId ? ' ⛓' : ''}
                  {style.latent ? ` · ${t('document.styleLatent', 'latent')}` : ''}
                </span>
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-6 shrink-0 px-1 text-mini"
                onClick={() => setEditingId(editingId === style.id ? null : style.id)}
              >
                {t('document.modifyStyle', 'Modify')}
              </Button>
            </div>
          );
        })}
        {styleFilter === 'in-use' && stylesInUse.size === 0 ? (
          <p className="p-2 text-xs opacity-60">
            {t('document.noStylesInUse', 'No styles in use yet.')}
          </p>
        ) : null}
      </div>

      {/* Create new style from selection. */}
      <div className="grid gap-1.5 rounded-md border border-border p-2">
        <span className="text-caption font-medium">
          {t('document.createStyle', 'Create style from selection')}
        </span>
        <FormErrorSummary errors={createErrors} />
        <Label htmlFor="document-new-style-name" className="text-caption">
          {t('document.styleName', 'Style name')}
          <RequiredMark />
        </Label>
        <Input
          id="document-new-style-name"
          value={newName}
          className="h-7 text-xs"
          placeholder={t('document.styleName', 'Style name')}
          aria-required
          aria-invalid={createErrors.length > 0 || undefined}
          aria-describedby={createErrors.length > 0 ? 'document-new-style-name-error' : undefined}
          onChange={(event) => setNewName(event.target.value)}
        />
        {createErrors[0] ? (
          <p id="document-new-style-name-error" className="text-xs text-destructive">
            {createErrors[0].message}
          </p>
        ) : null}
        <div className="flex gap-1">
          <ChoiceSelect
            className={selectClass}
            value={newKind}
            aria-label={t('document.styleKind', 'Style type')}
            onValueChange={(event) => setNewKind(event as DocumentStyleKind)}
          >
            <option value="paragraph">{t('document.paragraphStyle', 'Paragraph')}</option>
            <option value="character">{t('document.characterStyle', 'Character')}</option>
          </ChoiceSelect>
          <Button
            size="sm"
            className="h-7 shrink-0 text-xs"
            onClick={() => {
              setCreateSubmitted(true);
              if (!newName.trim() || !captured) {
                const fieldId = firstFormErrorFieldId(
                  collectFormErrors([
                    {
                      fieldId: 'document-new-style-name',
                      label: t('document.styleName', 'Style name'),
                      message: t('formFieldRequired'),
                    },
                  ]),
                );
                if (fieldId) focusFormField(fieldId);
                return;
              }
              const made = styleFromSelection(
                newName,
                newKind,
                captured,
                customStyles,
                Math.random().toString(36).slice(2, 8),
              );
              onCustomStylesChange(normalizeCustomStyles([...customStyles, made]));
              setEditingId(made.id);
              setNewName('');
              setCreateSubmitted(false);
              onApplyStyle(made.id, made.kind);
            }}
          >
            {t('document.create', 'Create')}
          </Button>
        </div>
      </div>

      {/* Modify / manage the selected style. */}
      {editing ? (
        <div className="grid gap-1.5 rounded-md border border-border p-2">
          <span className="text-caption font-medium">
            {t('document.modifyStyle', 'Modify')}: {editing.name}
            {editing.custom ? '' : ` (${t('document.builtinStyle', 'built-in')})`}
          </span>
          <div className="grid gap-1">
            <Label className={labelClass}>{t('document.styleName', 'Style name')}</Label>
            <Input
              aria-label={t('document.styleName')}
              value={editing.name}
              className="h-7 text-xs"
              onChange={(event) => patch(editing, { name: event.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <div className="grid gap-1">
              <Label className={labelClass}>{t('document.styleBasedOn', 'Based on')}</Label>
              <ChoiceSelect
                aria-label={t('document.styleBasedOn')}
                className={selectClass}
                value={editing.basedOn ?? ''}
                onValueChange={(event) => patch(editing, { basedOn: event || null })}
              >
                <option value="">{t('document.none', 'None')}</option>
                {catalogue
                  .filter((style) => style.kind === editing.kind && style.id !== editing.id)
                  .map((style) => (
                    <option key={style.id} value={style.id}>
                      {style.name}
                    </option>
                  ))}
              </ChoiceSelect>
            </div>
            {editing.kind === 'paragraph' ? (
              <div className="grid gap-1">
                <Label className={labelClass}>
                  {t('document.styleNext', 'Style for following paragraph')}
                </Label>
                <ChoiceSelect
                  aria-label={t('document.styleNext')}
                  className={selectClass}
                  value={editing.next ?? 'normal'}
                  onValueChange={(event) => patch(editing, { next: event })}
                >
                  {catalogue
                    .filter((style) => style.kind === 'paragraph')
                    .map((style) => (
                      <option key={style.id} value={style.id}>
                        {style.name}
                      </option>
                    ))}
                </ChoiceSelect>
              </div>
            ) : null}
            <div className="grid gap-1">
              <Label className={labelClass} htmlFor="document-style-font-size">
                {t('document.fontSize', 'Font size (pt)')}
              </Label>
              <OptionalNumericInput
                id="document-style-font-size"
                min={1}
                max={1638}
                step={0.5}
                unit="pt"
                className="h-7 text-xs"
                value={editing.character.format?.fontSizePt ?? null}
                onChange={(fontSizePt) =>
                  patch(editing, {
                    character: {
                      ...editing.character,
                      format: {
                        ...editing.character.format,
                        fontSizePt: fontSizePt ?? undefined,
                      },
                    },
                  })
                }
              />
            </div>
            <div className="grid gap-1">
              <Label className={labelClass}>{t('document.styleShortcut', 'Shortcut')}</Label>
              <Input
                className="h-7 text-xs"
                placeholder="Mod-Alt-5"
                value={editing.shortcut ?? ''}
                onChange={(event) =>
                  patch(editing, { shortcut: event.target.value.trim() || null })
                }
              />
            </div>
            {editing.kind === 'paragraph' ? (
              <>
                <div className="grid gap-1">
                  <Label className={labelClass}>{t('document.alignment', 'Alignment')}</Label>
                  <ChoiceSelect
                    aria-label={t('document.alignment')}
                    className={selectClass}
                    value={editing.textAlign ?? ''}
                    onValueChange={(event) =>
                      patch(editing, {
                        textAlign: (event || null) as DocumentStyle['textAlign'],
                      })
                    }
                  >
                    <option value="">{t('document.inherit', 'Inherit')}</option>
                    <option value="left">{t('document.alignLeft', 'Left')}</option>
                    <option value="center">{t('document.alignCenter', 'Center')}</option>
                    <option value="right">{t('document.alignRight', 'Right')}</option>
                    <option value="justify">{t('document.alignJustify', 'Justify')}</option>
                  </ChoiceSelect>
                </div>
                <div className="grid gap-1">
                  <Label className={labelClass} htmlFor="document-style-space-after">
                    {t('document.spaceAfter', 'Space after (pt)')}
                  </Label>
                  <OptionalNumericInput
                    id="document-style-space-after"
                    min={0}
                    max={500}
                    step={0.5}
                    unit="pt"
                    className="h-7 text-xs"
                    value={editing.paragraph.spaceAfterPt ?? null}
                    onChange={(spaceAfterPt) =>
                      patch(editing, {
                        paragraph: {
                          ...editing.paragraph,
                          spaceAfterPt: spaceAfterPt ?? undefined,
                        },
                      })
                    }
                  />
                </div>
              </>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
            {(
              [
                ['bold', t('document.bold', 'Bold')],
                ['italic', t('document.italic', 'Italic')],
                ['underline', t('document.underline', 'Underline')],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-1">
                <Checkbox
                  checked={editing.character[key] === true}
                  onCheckedChange={(event) =>
                    patch(editing, {
                      character: { ...editing.character, [key]: event },
                    })
                  }
                />
                {label}
              </label>
            ))}
            {(
              [
                ['quickStyle', t('document.styleInGallery', 'In gallery')],
                ['recommended', t('document.stylesRecommended', 'Recommended')],
                ['hidden', t('document.styleRestricted', 'Restricted (hidden)')],
                ['latent', t('document.styleLatentToggle', 'Latent (hide until used)')],
                ['unhideWhenUsed', t('document.styleUnhideWhenUsed', 'Show after first use')],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-1">
                <Checkbox
                  checked={editing[key] === true}
                  onCheckedChange={(event) => patch(editing, { [key]: event })}
                />
                {label}
              </label>
            ))}
          </div>
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant="secondary"
              className="h-7 text-xs"
              disabled={!captured}
              onClick={() => {
                if (captured) upsert(styleUpdatedFromSelection(editing, captured));
              }}
            >
              {t('document.updateStyleToMatch', 'Update to match selection')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => patch(editing, { priority: Math.max(0, editing.priority - 10) })}
            >
              {t('document.moveUp', 'Move up')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => patch(editing, { priority: editing.priority + 10 })}
            >
              {t('document.moveDown', 'Move down')}
            </Button>
            {editing.custom ? (
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs"
                onClick={() => {
                  remove(editing.id);
                  setEditingId(null);
                }}
              >
                {editing.id.startsWith('user-')
                  ? t('document.deleteStyle', 'Delete style')
                  : t('document.resetStyle', 'Reset to default')}
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Organizer: export / import style sets. */}
      <div className="flex gap-1">
        <Button
          size="sm"
          variant="secondary"
          className="h-7 flex-1 text-xs"
          disabled={!customStyles.length}
          onClick={downloadStyles}
        >
          {t('document.exportStyles', 'Export styles')}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          className="h-7 flex-1 text-xs"
          onClick={() => importRef.current?.click()}
        >
          {t('document.importStyles', 'Import styles')}
        </Button>
        <input
          ref={importRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file) return;
            fireAndForget(
              'import document styles file',
              file.text().then((text) => {
                const imported = importStylesJson(text);
                if (imported) onCustomStylesChange(mergeImportedStyles(customStyles, imported));
              }),
            );
          }}
        />
      </div>
    </div>
  );
}
