import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { getAccountLocale } from '@dockflow/lib/date-time/account-locale';
import type { Editor } from '@tiptap/react';
import { XIcon } from 'lucide-animated';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { addDocumentVersion } from '../../functions/add-document-version';
import {
  BACKSTAGE_TEMPLATES,
  type CustomProperty,
  type CustomPropertyType,
  DEFAULT_PDF_EXPORT,
  type DocumentProperties,
  type DocumentTemplate,
  type DocumentVersion,
  type FinalState,
  type InspectionFinding,
  OPEN_MODES,
  type OpenMode,
  type PdfExportOptions,
  PROPERTY_FIELDS,
  type RecentDocument,
  type RecoverySnapshot,
  TEMPLATE_PREVIEW_SIZES,
  TEXT_ENCODINGS,
  type TellMeCommand,
  type TemplatePreviewSize,
} from '../../functions/backstage';
import { closeDecision } from '../../functions/close-decision';
import { compareVersions } from '../../functions/compare-versions';
import { documentStatistics } from '../../functions/document-statistics';
import { editingAllowed } from '../../functions/editing-allowed';
import { inspectDocument } from '../../functions/inspect-document';
import { normalizeDocumentProperties } from '../../functions/normalize-document-properties';
import { normalizeRecentDocuments } from '../../functions/normalize-recent-documents';
import { normalizeRecoverySnapshots } from '../../functions/normalize-recovery-snapshots';
import { normalizeTemplatePreviewSize } from '../../functions/normalize-template-preview-size';
import { normalizeTextEncoding } from '../../functions/normalize-text-encoding';
import { pushRecentDocument } from '../../functions/push-recent-document';
import { recoveryNeeded } from '../../functions/recovery-needed';
import { registerUserTemplate } from '../../functions/register-user-template';
import { removeCustomProperty } from '../../functions/remove-custom-property';
import { removePersonalInformation } from '../../functions/remove-personal-information';
import { removeRecentDocument } from '../../functions/remove-recent-document';
import { searchCommands } from '../../functions/search-commands';
import { searchTemplates } from '../../functions/search-templates';
import { templateCategories } from '../../functions/template-categories';
import { templatePreviewLines } from '../../functions/template-preview-lines';
import { templateStarterContent } from '../../functions/template-starter-content';
import { toggleMarkFinal } from '../../functions/toggle-mark-final';
import { togglePinRecent } from '../../functions/toggle-pin-recent';
import { upsertCustomProperty } from '../../functions/upsert-custom-property';
import { upsertRecoverySnapshot } from '../../functions/upsert-recovery-snapshot';
import { validateCustomProperty } from '../../functions/validate-custom-property';
import { validatePdfExportOptions } from '../../functions/validate-pdf-export-options';
import { versionById } from '../../functions/version-by-id';
import { HoverAnimatedIcon } from '../pdf/animated-icon';

const KEYS = {
  recent: 'dockflow-document-backstage-recent',
  properties: 'dockflow-document-backstage-properties',
  custom: 'dockflow-document-backstage-custom-properties',
  versions: 'dockflow-document-backstage-versions',
  recovery: 'dockflow-document-backstage-recovery',
  templates: 'dockflow-document-backstage-templates',
  final: 'dockflow-document-backstage-final',
  previewSize: 'dockflow-document-backstage-preview-size',
} as const;

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = readScopedMirror(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key: string, value: unknown): void {
  try {
    writeScopedMirror(key, JSON.stringify(value));
  } catch {
    // storage unavailable; state stays session-local
  }
}

const TELL_ME_COMMANDS: TellMeCommand[] = [
  { id: 'formats', label: 'Check compatibility', keywords: 'file formats word version' },
  { id: 'accessibility', label: 'Check accessibility', keywords: 'alt text headings checker' },
  { id: 'print', label: 'Print', keywords: 'printer pdf export pages' },
  { id: 'collaboration', label: 'Share', keywords: 'invite people permissions link' },
  { id: 'macros', label: 'Trust Center', keywords: 'macro security protected view' },
  { id: 'shortcuts', label: 'Keyboard shortcuts', keywords: 'help keys reference' },
  { id: 'verification', label: 'Verification', keywords: 'fixtures round trip diff' },
  { id: 'coreEditing', label: 'Core editing', keywords: 'marks autoformat smart tags' },
];

const inputClass = 'h-7 rounded border border-border bg-transparent px-1 text-xs';
const buttonClass =
  'cursor-pointer rounded border border-border px-2 py-0.5 text-xs hover:bg-accent';

/**
 * Backstage bar (§1): recent documents, open modes, AutoRecover,
 * version history, properties + statistics, Inspect Document, mark as
 * final, template search, PDF export options and Tell Me — plus links
 * into the compatibility/accessibility/print/share/Trust Center bars.
 */
export function DocumentBackstageBar({
  editor,
  onClose,
  onOpenBar,
}: {
  editor: Editor;
  onClose: () => void;
  onOpenBar: (id: string) => void;
}) {
  const { t } = useTranslation();
  const [recent, setRecent] = useState<RecentDocument[]>(() =>
    normalizeRecentDocuments(loadJson(KEYS.recent, [])),
  );
  const [properties, setProperties] = useState<DocumentProperties>(() =>
    normalizeDocumentProperties(loadJson(KEYS.properties, {})),
  );
  const [custom, setCustom] = useState<CustomProperty[]>(() => loadJson(KEYS.custom, []));
  const [versions, setVersions] = useState<DocumentVersion[]>(() => loadJson(KEYS.versions, []));
  const [recovery, setRecovery] = useState<RecoverySnapshot[]>(() =>
    normalizeRecoverySnapshots(loadJson(KEYS.recovery, [])),
  );
  const [templates, setTemplates] = useState<DocumentTemplate[]>(() =>
    loadJson(KEYS.templates, BACKSTAGE_TEMPLATES),
  );
  const [finalState, setFinalState] = useState<FinalState>(() =>
    loadJson(KEYS.final, { final: false, markedAt: null }),
  );
  const [mode, setMode] = useState<OpenMode>('edit');
  const [encoding, setEncoding] = useState(() => normalizeTextEncoding('utf-8'));
  const [findings, setFindings] = useState<InspectionFinding[] | null>(null);
  const [removedInfo, setRemovedInfo] = useState<string[]>([]);
  const [customDraft, setCustomDraft] = useState<CustomProperty>({
    name: '',
    type: 'text',
    value: '',
  });
  const [customError, setCustomError] = useState<string | null>(null);
  const [templateQuery, setTemplateQuery] = useState('');
  const [previewSize, setPreviewSize] = useState<TemplatePreviewSize>(() =>
    normalizeTemplatePreviewSize(loadJson(KEYS.previewSize, 'medium')),
  );
  const [templateCategory, setTemplateCategory] = useState('');
  const [pdfOptions, setPdfOptions] = useState<PdfExportOptions>(DEFAULT_PDF_EXPORT);
  const [tellMeQuery, setTellMeQuery] = useState('');
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const templateFileRef = useRef<HTMLInputElement>(null);

  const stats = useMemo(() => documentStatistics(editor.getText()), [editor]);
  const pdfErrors = validatePdfExportOptions(pdfOptions, stats.pages);
  const templateResults = searchTemplates(templates, templateQuery, templateCategory || undefined);
  const tellMeResults = searchCommands(TELL_ME_COMMANDS, tellMeQuery);
  const preview = previewId ? versionById(versions, previewId) : null;
  const comparison =
    preview && versions[0] && preview.id !== versions[0].id
      ? compareVersions(preview, versions[0])
      : null;

  useEffect(() => {
    editor.setEditable(editingAllowed(mode, finalState));
  }, [editor, mode, finalState]);

  useEffect(() => {
    const onUpdate = () => setDirty(true);
    editor.on('update', onUpdate);
    return () => {
      editor.off('update', onUpdate);
    };
  }, [editor]);

  // AutoRecover: periodic recovery snapshot of the current document.
  useEffect(() => {
    const snapshot = () => {
      setRecovery((list) => {
        const next = upsertRecoverySnapshot(list, {
          id: 'current',
          title: properties.title || t('document.backstageUntitled', 'Untitled document'),
          savedAt: Date.now(),
          content: editor.getHTML(),
        });
        saveJson(KEYS.recovery, next);
        return next;
      });
    };
    const timer = setInterval(snapshot, 30_000);
    return () => clearInterval(timer);
  }, [editor, properties.title, t]);

  const persistRecent = (next: RecentDocument[]) => {
    setRecent(next);
    saveJson(KEYS.recent, next);
  };

  const openLocalFile = async (file: File) => {
    const buffer = await file.arrayBuffer();
    const text = new TextDecoder(encoding).decode(buffer);
    if (/\.html?$/i.test(file.name)) {
      editor.commands.setContent(text);
    } else {
      const html = text
        .split(/\n\s*\n/)
        .map(
          (para) =>
            `<p>${para.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>')}</p>`,
        )
        .join('');
      editor.commands.setContent(html || '<p></p>');
    }
    persistRecent(
      pushRecentDocument(recent, {
        id: `file:${file.name}`,
        title: file.name,
        path: file.name,
        openedAt: Date.now(),
      }),
    );
  };

  const saveCopy = () => {
    const blob = new Blob([editor.getHTML()], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${properties.title || 'document'}-copy.html`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const saveVersion = () => {
    const next = addDocumentVersion(versions, {
      id: `v${Date.now()}`,
      label: new Date().toLocaleString(getAccountLocale().locale, {
        timeZone: getAccountLocale().timeZone,
      }),
      createdAt: Date.now(),
      content: editor.getHTML(),
    });
    setVersions(next);
    saveJson(KEYS.versions, next);
  };

  // New from template: snapshot the current document into version
  // history first so creating never destroys unsaved work, then load
  // the starter as a fresh editable document (final/read-only cleared).
  const createFromTemplate = (template: DocumentTemplate) => {
    const starter = templateStarterContent(template);
    if (starter === null) return;
    if (editor.getText().trim()) {
      const next = addDocumentVersion(versions, {
        id: `v${Date.now()}`,
        label: `${t('document.backstageBeforeTemplate', 'Before template')}: ${template.title}`,
        createdAt: Date.now(),
        content: editor.getHTML(),
      });
      setVersions(next);
      saveJson(KEYS.versions, next);
    }
    editor.commands.setContent(starter);
    setMode('edit');
    const cleared = { final: false, markedAt: null };
    setFinalState(cleared);
    saveJson(KEYS.final, cleared);
    persistRecent(
      pushRecentDocument(recent, {
        id: `template:${template.id}`,
        title: template.title,
        path: template.category,
        openedAt: Date.now(),
      }),
    );
  };

  const addCustom = () => {
    const error = validateCustomProperty(customDraft);
    setCustomError(error);
    if (error) return;
    const next = upsertCustomProperty(custom, customDraft);
    setCustom(next);
    saveJson(KEYS.custom, next);
    setCustomDraft({ name: '', type: 'text', value: '' });
  };

  const stripPersonalInfo = () => {
    const result = removePersonalInformation(properties, custom);
    setProperties(result.properties);
    setCustom(result.custom);
    setRemovedInfo(result.removed);
    saveJson(KEYS.properties, result.properties);
    saveJson(KEYS.custom, result.custom);
  };

  return (
    <div className="flex max-h-96 flex-col gap-2 overflow-y-auto border-b border-border p-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium">{t('document.backstage', 'File')}</span>
        <label className="flex items-center gap-1 text-xs">
          {t('document.backstageOpenMode', 'Open mode')}
          <ChoiceSelect
            aria-label={t('document.backstageOpenMode', 'Open mode')}
            value={mode}
            onValueChange={(event) => setMode(event as OpenMode)}
            className={inputClass}
          >
            {OPEN_MODES.map((item) => (
              <option key={item} value={item}>
                {t(`document.backstageMode.${item}`, item)}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <label className="flex items-center gap-1 text-xs">
          {t('document.backstageEncoding', 'Encoding')}
          <ChoiceSelect
            aria-label={t('document.backstageEncoding', 'Encoding')}
            value={encoding}
            onValueChange={(event) => setEncoding(normalizeTextEncoding(event))}
            className={inputClass}
          >
            {TEXT_ENCODINGS.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => fileRef.current?.click()}
        >
          {t('document.backstageOpenFile', 'Open local file…')}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".txt,.md,.html,.htm"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void openLocalFile(file);
            event.target.value = '';
          }}
        />
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={saveCopy}
        >
          {t('document.backstageSaveCopy', 'Save a Copy')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => {
            const next = toggleMarkFinal(finalState, Date.now());
            setFinalState(next);
            saveJson(KEYS.final, next);
          }}
        >
          {finalState.final
            ? t('document.backstageUnmarkFinal', 'Marked as final — undo')
            : t('document.backstageMarkFinal', 'Mark as final')}
        </Button>
        <span className="text-xs text-muted-foreground">
          {closeDecision(dirty) === 'prompt'
            ? t('document.backstageUnsaved', 'Unsaved changes — closing will prompt')
            : t('document.backstageSaved', 'No unsaved changes')}
        </span>
        <Button
          variant="plain"
          size="none"
          type="button"
          aria-label={t('document.backstageClose', 'Close File')}
          className="ms-auto cursor-pointer"
          onClick={onClose}
        >
          <HoverAnimatedIcon icon={XIcon} className="size-4" />
        </Button>
      </div>

      <div className="flex flex-wrap gap-1">
        {TELL_ME_COMMANDS.slice(0, 5).map((cmd) => (
          <Button
            variant="outline"
            size="sm"
            key={cmd.id}
            type="button"
            className={buttonClass}
            onClick={() => onOpenBar(cmd.id)}
          >
            {t(`document.backstageLink.${cmd.id}`, cmd.label)}
          </Button>
        ))}
        <Input
          aria-label={t('document.backstageTellMe', 'Tell me what you want to do')}
          placeholder={t('document.backstageTellMe', 'Tell me what you want to do')}
          value={tellMeQuery}
          onChange={(event) => setTellMeQuery(event.target.value)}
          className={`${inputClass} w-56`}
        />
        {tellMeQuery
          ? tellMeResults.map((cmd) => (
              <Button
                variant="outline"
                size="sm"
                key={cmd.id}
                type="button"
                className={buttonClass}
                onClick={() => onOpenBar(cmd.id)}
              >
                {cmd.label}
              </Button>
            ))
          : null}
      </div>

      <div className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-52 flex-col gap-1">
          <span className="text-xs font-medium">
            {t('document.backstageRecent', 'Recent documents')}
          </span>
          {recent.length === 0 ? (
            <span className="text-xs text-muted-foreground">
              {t('document.backstageRecentEmpty', 'No recent documents yet')}
            </span>
          ) : (
            recent.map((item) => (
              <span key={item.id} className="flex items-center gap-1 text-xs">
                <span className="max-w-40 truncate">{item.title}</span>
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  className={buttonClass}
                  onClick={() => persistRecent(togglePinRecent(recent, item.id))}
                >
                  {item.pinned
                    ? t('document.backstageUnpin', 'Unpin')
                    : t('document.backstagePin', 'Pin')}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  className={buttonClass}
                  onClick={() => persistRecent(removeRecentDocument(recent, item.id))}
                >
                  {t('document.backstageRemove', 'Remove')}
                </Button>
              </span>
            ))
          )}
          {recent.length ? (
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={buttonClass}
              onClick={() => persistRecent([])}
            >
              {t('document.backstageClearRecent', 'Clear recent')}
            </Button>
          ) : null}
          <span className="mt-1 text-xs font-medium">
            {t('document.backstageRecovery', 'Recover unsaved documents')}
          </span>
          {recovery.length === 0 ? (
            <span className="text-xs text-muted-foreground">
              {t('document.backstageRecoveryEmpty', 'No recovery snapshots yet')}
            </span>
          ) : (
            recovery.map((item) => (
              <span key={item.id} className="flex items-center gap-1 text-xs">
                <span className="max-w-40 truncate">
                  {item.title} ·{' '}
                  {new Date(item.savedAt).toLocaleTimeString(getAccountLocale().locale, {
                    timeZone: getAccountLocale().timeZone,
                  })}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  className={buttonClass}
                  disabled={!recoveryNeeded(item, 0)}
                  onClick={() => editor.commands.setContent(item.content)}
                >
                  {t('document.backstageRestore', 'Restore')}
                </Button>
              </span>
            ))
          )}
        </div>

        <div className="flex min-w-52 flex-col gap-1">
          <span className="text-xs font-medium">
            {t('document.backstageVersions', 'Version history')}
          </span>
          <Button
            variant="outline"
            size="sm"
            type="button"
            className={buttonClass}
            onClick={saveVersion}
          >
            {t('document.backstageSaveVersion', 'Save version')}
          </Button>
          {versions.map((version) => (
            <span key={version.id} className="flex items-center gap-1 text-xs">
              <span className="max-w-40 truncate">
                {version.label} · {version.wordCount} {t('document.words', 'words')}
              </span>
              <Button
                variant="outline"
                size="sm"
                type="button"
                className={buttonClass}
                onClick={() => setPreviewId(version.id)}
              >
                {t('document.backstagePreview', 'Preview')}
              </Button>
              <Button
                variant="outline"
                size="sm"
                type="button"
                className={buttonClass}
                onClick={() => editor.commands.setContent(version.content)}
              >
                {t('document.backstageRestore', 'Restore')}
              </Button>
            </span>
          ))}
          {preview ? (
            <span className="max-w-72 text-xs text-muted-foreground">
              {preview.content.replace(/<[^>]+>/g, ' ').slice(0, 160)}
              {comparison
                ? ` · ${t('document.backstageCompare', 'vs latest')}: ${comparison.wordsDelta >= 0 ? '+' : ''}${comparison.wordsDelta} ${t('document.words', 'words')}, +${comparison.addedLines}/-${comparison.removedLines} ${t('document.backstageLines', 'lines')}`
                : ''}
            </span>
          ) : null}
          <span className="mt-1 text-xs font-medium">
            {t('document.backstageTemplates', 'Templates')}
          </span>
          <span className="flex gap-1">
            <Input
              aria-label={t('document.backstageTemplateSearch', 'Search templates')}
              placeholder={t('document.backstageTemplateSearch', 'Search templates')}
              value={templateQuery}
              onChange={(event) => setTemplateQuery(event.target.value)}
              className={inputClass}
            />
            <ChoiceSelect
              aria-label={t('document.backstageTemplateCategory', 'Category')}
              value={templateCategory}
              onValueChange={(event) => setTemplateCategory(event)}
              className={inputClass}
            >
              <option value="">{t('document.backstageAllCategories', 'All categories')}</option>
              {templateCategories(templates).map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </ChoiceSelect>
            <ChoiceSelect
              aria-label={t('document.backstagePreview', 'Preview')}
              value={previewSize}
              onValueChange={(event) => {
                const next = normalizeTemplatePreviewSize(event);
                setPreviewSize(next);
                saveJson(KEYS.previewSize, next);
              }}
              className={inputClass}
            >
              {TEMPLATE_PREVIEW_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size[0]?.toUpperCase()}
                </option>
              ))}
            </ChoiceSelect>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={buttonClass}
              onClick={() => templateFileRef.current?.click()}
            >
              {t('document.backstageAddTemplate', 'Add .dotx/.dotm…')}
            </Button>
            <input
              ref={templateFileRef}
              type="file"
              accept=".dotx,.dotm"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) {
                  const next = registerUserTemplate(templates, file.name);
                  setTemplates(next);
                  saveJson(KEYS.templates, next);
                }
                event.target.value = '';
              }}
            />
          </span>
          <span className="flex max-w-96 flex-wrap gap-1">
            {templateResults.map((item) => {
              const starter = templateStarterContent(item);
              const thumb =
                previewSize === 'small'
                  ? 'h-14 w-11'
                  : previewSize === 'large'
                    ? 'h-28 w-20'
                    : 'h-20 w-14';
              return (
                <Button
                  variant="outline"
                  size="none"
                  key={item.id}
                  type="button"
                  aria-label={`${item.title} · ${item.category}`}
                  disabled={starter === null}
                  onClick={() => createFromTemplate(item)}
                  className="flex cursor-pointer flex-col items-center gap-0.5 rounded border border-border p-1 text-xs hover:bg-accent disabled:cursor-default disabled:opacity-60"
                >
                  <span
                    aria-hidden
                    style={{
                      fontSize: previewSize === 'small' ? 4 : previewSize === 'large' ? 7 : 5,
                    }}
                    className={`block overflow-hidden rounded-sm border border-border bg-background p-1 text-start text-muted-foreground ${thumb}`}
                  >
                    <span className="block whitespace-pre-line">
                      {templatePreviewLines(item).join('\n')}
                    </span>
                  </span>
                  <span className="max-w-24 truncate">
                    {item.title} · {item.category}
                    {item.custom ? ` · ${t('document.backstageCustom', 'custom')}` : ''}
                  </span>
                </Button>
              );
            })}
          </span>
        </div>

        <div className="flex min-w-64 flex-col gap-1">
          <span className="text-xs font-medium">
            {t('document.backstageProperties', 'Document properties')}
          </span>
          {PROPERTY_FIELDS.map((field) => (
            <label key={field} className="flex items-center gap-1 text-xs">
              <span className="w-20">{t(`document.backstageProp.${field}`, field)}</span>
              <Input
                aria-label={t(`document.backstageProp.${field}`, field)}
                value={properties[field]}
                onChange={(event) => {
                  const next = { ...properties, [field]: event.target.value };
                  setProperties(next);
                  saveJson(KEYS.properties, next);
                }}
                className={`${inputClass} flex-1`}
              />
            </label>
          ))}
          <span className="text-xs text-muted-foreground">
            {t('document.backstageStatistics', 'Statistics')}: {stats.pages}{' '}
            {t('document.backstagePages', 'pages')} · {stats.words} {t('document.words', 'words')} ·{' '}
            {stats.characters} {t('document.backstageChars', 'characters')} · {stats.lines}{' '}
            {t('document.backstageLines', 'lines')} · {stats.paragraphs}{' '}
            {t('document.backstageParagraphs', 'paragraphs')}
          </span>
          <span className="flex flex-wrap gap-1">
            <Input
              aria-label={t('document.backstageCustomName', 'Custom property name')}
              placeholder={t('document.backstageCustomName', 'Custom property name')}
              value={customDraft.name}
              onChange={(event) => setCustomDraft({ ...customDraft, name: event.target.value })}
              className={inputClass}
            />
            <ChoiceSelect
              aria-label={t('document.backstageCustomType', 'Type')}
              value={customDraft.type}
              onValueChange={(event) =>
                setCustomDraft({ ...customDraft, type: event as CustomPropertyType })
              }
              className={inputClass}
            >
              {(['text', 'number', 'date', 'yes-no'] as CustomPropertyType[]).map((item) => (
                <option key={item} value={item}>
                  {t(`document.backstageCustomTypeValue.${item}`, item)}
                </option>
              ))}
            </ChoiceSelect>
            <Input
              aria-label={t('document.backstageCustomValue', 'Value')}
              placeholder={t('document.backstageCustomValue', 'Value')}
              value={customDraft.value}
              onChange={(event) => setCustomDraft({ ...customDraft, value: event.target.value })}
              className={inputClass}
            />
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={buttonClass}
              onClick={addCustom}
            >
              {t('document.backstageAddCustom', 'Add property')}
            </Button>
          </span>
          {customError ? (
            <span className="text-xs text-destructive">
              {t(`document.backstageCustomError.${customError}`, customError)}
            </span>
          ) : null}
          {custom.map((prop) => (
            <span key={prop.name} className="flex items-center gap-1 text-xs">
              {prop.name} ({prop.type}): {prop.value}
              <Button
                variant="outline"
                size="sm"
                type="button"
                className={buttonClass}
                onClick={() => {
                  const next = removeCustomProperty(custom, prop.name);
                  setCustom(next);
                  saveJson(KEYS.custom, next);
                }}
              >
                {t('document.backstageRemove', 'Remove')}
              </Button>
            </span>
          ))}
          <span className="flex flex-wrap gap-1">
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={buttonClass}
              onClick={() => setFindings(inspectDocument(editor.getJSON(), properties, custom))}
            >
              {t('document.backstageInspect', 'Inspect Document')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={buttonClass}
              onClick={stripPersonalInfo}
            >
              {t('document.backstageRemovePersonal', 'Remove personal information')}
            </Button>
          </span>
          {findings ? (
            <span className="text-xs text-muted-foreground">
              {findings.length === 0
                ? t('document.backstageInspectClean', 'Nothing to inspect — document is clean')
                : findings
                    .map(
                      (finding) =>
                        `${t(`document.backstageInspectKind.${finding.kind}`, finding.kind)}: ${finding.count}`,
                    )
                    .join(' · ')}
            </span>
          ) : null}
          {removedInfo.length ? (
            <span className="text-xs text-muted-foreground">
              {t('document.backstageRemoved', 'Removed')}: {removedInfo.join(', ')}
            </span>
          ) : null}
          <span className="mt-1 text-xs font-medium">
            {t('document.backstagePdf', 'Export to PDF')}
          </span>
          <span className="flex flex-wrap items-center gap-1 text-xs">
            <ChoiceSelect
              aria-label={t('document.backstagePdfRange', 'Range')}
              value={pdfOptions.range}
              onValueChange={(event) =>
                setPdfOptions({
                  ...pdfOptions,
                  range: event as PdfExportOptions['range'],
                })
              }
              className={inputClass}
            >
              {(['all', 'current', 'selection', 'pages'] as PdfExportOptions['range'][]).map(
                (item) => (
                  <option key={item} value={item}>
                    {t(`document.backstagePdfRangeValue.${item}`, item)}
                  </option>
                ),
              )}
            </ChoiceSelect>
            {pdfOptions.range === 'pages' ? (
              <Input
                aria-label={t('document.backstagePdfPages', 'Pages (e.g. 1-3, 5)')}
                placeholder={t('document.backstagePdfPages', 'Pages (e.g. 1-3, 5)')}
                value={pdfOptions.pages}
                onChange={(event) => setPdfOptions({ ...pdfOptions, pages: event.target.value })}
                className={inputClass}
              />
            ) : null}
            {(['markup', 'bookmarks', 'tagged'] as const).map((key) => (
              <label key={key} className="flex items-center gap-1">
                <Checkbox
                  checked={pdfOptions[key]}
                  onCheckedChange={(event) => setPdfOptions({ ...pdfOptions, [key]: event })}
                />
                {t(`document.backstagePdfOption.${key}`, key)}
              </label>
            ))}
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={buttonClass}
              disabled={pdfErrors.length > 0}
              onClick={() => onOpenBar('print')}
            >
              {t('document.backstagePdfExport', 'Export…')}
            </Button>
          </span>
          {pdfErrors.length ? (
            <span className="text-xs text-destructive">
              {pdfErrors
                .map((error) => t(`document.backstagePdfError.${error}`, error))
                .join(' · ')}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
