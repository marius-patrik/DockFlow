import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { HoverAnimatedIcon } from '@dockflow/plugin-document/components/pdf/animated-icon';
import type { Editor } from '@tiptap/react';
import { XIcon } from 'lucide-animated';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { jumpToBlock } from '@/components/document/DocumentViewBar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import {
  A11Y_LANGUAGES,
  type A11yMetadata,
  type A11ySettings,
  accessibilityGate,
  announcementFor,
  applyAltText,
  checkAccessibility,
  collectAltTextTargets,
  designateTableHeader,
  generateAltDescription,
  type HeadingEntry,
  headingTree,
  normalizeA11yMetadata,
  normalizeA11ySettings,
  readingOrder,
} from '@/lib/document/accessibility';

export const ACCESSIBILITY_SETTINGS_KEY = 'dockflow-document-accessibility';

interface StoredA11y {
  metadata: A11yMetadata;
  settings: A11ySettings;
}

function loadStored(): StoredA11y {
  try {
    const raw = JSON.parse(readScopedMirror(ACCESSIBILITY_SETTINGS_KEY) ?? '{}') as {
      metadata?: unknown;
      settings?: unknown;
    };
    return {
      metadata: normalizeA11yMetadata(raw.metadata),
      settings: normalizeA11ySettings(raw.settings),
    };
  } catch {
    return { metadata: normalizeA11yMetadata(null), settings: normalizeA11ySettings(null) };
  }
}

function A11yToggle({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-1 text-xs">
      <Checkbox checked={value} onCheckedChange={(event) => onChange(event)} />
      {label}
    </label>
  );
}

function flattenHeadings(
  entries: HeadingEntry[],
  depth = 0,
): Array<HeadingEntry & { depth: number }> {
  return entries.flatMap((entry) => [
    { ...entry, depth },
    ...flattenHeadings(entry.children, depth + 1),
  ]);
}

/**
 * Accessibility bar (Word §17): checker with errors/warnings/tips and
 * fix guidance, document title/language, alt-text editor with
 * generated descriptions, heading-structure navigation, reading
 * order, Read Aloud, check-on-save/export + high-contrast +
 * announcement settings. Contract: .agents/requirements/document-accessibility.md.
 */
export function DocumentAccessibilityBar({
  editor,
  onClose,
}: {
  editor: Editor;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [stored, setStored] = useState<StoredA11y>(loadStored);
  const [version, setVersion] = useState(0);
  const [announcement, setAnnouncement] = useState('');
  const [targetIndex, setTargetIndex] = useState(0);
  const [altTitle, setAltTitle] = useState('');
  const [altDescription, setAltDescription] = useState('');
  const [altDecorative, setAltDecorative] = useState(false);
  const [altSyncKey, setAltSyncKey] = useState<string | null>(null);

  const { metadata, settings } = stored;
  const docJson = useMemo(() => (version >= 0 ? editor.getJSON() : {}), [editor, version]);
  const report = useMemo(() => checkAccessibility(docJson, metadata), [docJson, metadata]);
  const targets = useMemo(() => collectAltTextTargets(docJson), [docJson]);
  const headings = useMemo(() => flattenHeadings(headingTree(docJson)), [docJson]);
  const order = useMemo(() => readingOrder(docJson), [docJson]);
  const target = targets[Math.min(targetIndex, Math.max(0, targets.length - 1))];
  const gate = accessibilityGate(report, settings, 'save');
  const exportGate = accessibilityGate(report, settings, 'export');

  const persist = (next: StoredA11y) => {
    setStored(next);
    try {
      writeScopedMirror(ACCESSIBILITY_SETTINGS_KEY, JSON.stringify(next));
    } catch {
      // Storage full/blocked: settings still apply for this session.
    }
  };
  const setMetadata = (patch: Partial<A11yMetadata>) =>
    persist({ ...stored, metadata: { ...metadata, ...patch } });
  const setSettings = (patch: Partial<A11ySettings>) =>
    persist({ ...stored, settings: { ...settings, ...patch } });

  const announce = (message: string) => {
    if (settings.announcements) setAnnouncement(message);
  };

  // Sync the alt editor when the picked object (or its stored alt text)
  // changes: adjust state during render when the sync key moves.
  const nextAltSyncKey = [
    target?.index ?? -1,
    version,
    target?.alt.title ?? '',
    target?.alt.description ?? '',
    target?.alt.decorative ?? false,
  ].join('|');
  if (nextAltSyncKey !== altSyncKey) {
    setAltSyncKey(nextAltSyncKey);
    setAltTitle(target?.alt.title ?? '');
    setAltDescription(target?.alt.description ?? '');
    setAltDecorative(target?.alt.decorative ?? false);
  }

  // High contrast + focus indicators on the editor surface.
  useEffect(() => {
    const host = editor.view.dom.closest('.dockflow-doc-editor') ?? editor.view.dom.parentElement;
    host?.classList.toggle('dockflow-doc-a11y-contrast', settings.highContrast);
    return () => host?.classList.remove('dockflow-doc-a11y-contrast');
  }, [editor, settings.highContrast]);

  const runCheck = () => {
    setVersion((value) => value + 1);
    announce(
      announcementFor({
        kind: 'check-complete',
        errors: report.summary.errors,
        warnings: report.summary.warnings,
        tips: report.summary.tips,
      }),
    );
  };

  const applyAlt = () => {
    if (!target) return;
    const next = applyAltText(editor.getJSON(), target.path, {
      title: altTitle,
      description: altDescription,
      decorative: altDecorative,
    });
    editor.commands.setContent(next as never);
    setVersion((value) => value + 1);
    announce(t('document.a11yAltApplied', 'Alt text applied.'));
  };

  const generateAlt = () => {
    if (!target) return;
    const generated = generateAltDescription(target);
    setAltDescription(generated.description);
    setAltDecorative(false);
    announce(
      `${t('document.a11yGenerated', 'Generated description')} (${generated.confidence}): ${generated.description}`,
    );
  };

  const fixHeader = (path: number[] | null) => {
    if (!path) return;
    editor.commands.setContent(designateTableHeader(editor.getJSON(), path) as never);
    setVersion((value) => value + 1);
    announce(t('document.a11yHeaderFixed', 'Header row designated.'));
  };

  const readAloud = () => {
    if (!('speechSynthesis' in window)) return;
    const utterance = new SpeechSynthesisUtterance(
      order
        .map((entry) => entry.label)
        .join('. ')
        .slice(0, 8000),
    );
    if (metadata.language) utterance.lang = metadata.language;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  };

  return (
    <section
      aria-label={t('document.a11yTitle', 'Accessibility')}
      className="flex max-h-96 shrink-0 flex-col gap-2 overflow-auto border-b border-border bg-(--shell-background) px-2 py-2"
    >
      <div aria-live="polite" className="sr-only">
        {announcement}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium">{t('document.a11yTitle', 'Accessibility')}</span>
        <Button size="sm" variant="secondary" className="h-6 px-1.5 text-xs" onClick={runCheck}>
          {t('document.a11yCheck', 'Check accessibility')}
        </Button>
        <span className="text-xs text-muted-foreground" role="status">
          {t(
            'document.a11ySummary',
            '{{errors}} errors · {{warnings}} warnings · {{tips}} tips · score {{score}}',
            {
              errors: report.summary.errors,
              warnings: report.summary.warnings,
              tips: report.summary.tips,
              score: report.summary.score,
            },
          )}
        </span>
        <Button size="sm" variant="ghost" className="h-6 px-1.5 text-xs" onClick={readAloud}>
          {t('document.a11yReadAloud', 'Read aloud')}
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

      {gate.remind || exportGate.remind ? (
        <p className="text-xs text-destructive" role="alert">
          {[gate.message, exportGate.message].filter(Boolean).join(' ')}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="a11y-doc-title" className="flex items-center gap-1 text-xs">
          {t('document.a11yDocTitle', 'Document title')}
          <Input
            id="a11y-doc-title"
            value={metadata.title}
            className="h-6 w-44 text-xs"
            onChange={(event) => setMetadata({ title: event.target.value })}
          />
        </label>
        <label htmlFor="a11y-language" className="flex items-center gap-1 text-xs">
          {t('document.a11yLanguage', 'Language')}
          <ChoiceSelect
            id="a11y-language"
            value={metadata.language}
            className="h-6 rounded border border-border bg-transparent text-xs"
            onValueChange={(event) => setMetadata({ language: event })}
          >
            <option value="">{t('document.a11yLanguageNone', 'Not set')}</option>
            {A11Y_LANGUAGES.map((language) => (
              <option key={language.tag} value={language.tag}>
                {language.label} ({language.tag})
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <A11yToggle
          label={t('document.a11yCheckOnSave', 'Check on save')}
          value={settings.checkOnSave}
          onChange={(value) => setSettings({ checkOnSave: value })}
        />
        <A11yToggle
          label={t('document.a11yCheckOnExport', 'Check on export')}
          value={settings.checkOnExport}
          onChange={(value) => setSettings({ checkOnExport: value })}
        />
        <A11yToggle
          label={t('document.a11yHighContrast', 'High contrast')}
          value={settings.highContrast}
          onChange={(value) => setSettings({ highContrast: value })}
        />
        <A11yToggle
          label={t('document.a11yAnnouncements', 'Screen-reader announcements')}
          value={settings.announcements}
          onChange={(value) => setSettings({ announcements: value })}
        />
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="text-xs font-medium">{t('document.a11yIssues', 'Issues')}</h3>
          {report.issues.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {t('document.a11yNoIssues', 'No accessibility issues found.')}
            </p>
          ) : (
            <ul className="flex flex-col gap-1">
              {report.issues.slice(0, 50).map((issue) => (
                <li key={issue.id} className="text-xs">
                  <Button
                    variant="plain"
                    size="none"
                    type="button"
                    className="text-start font-medium underline-offset-2 hover:underline focus-visible:outline-(length:--ring-width)"
                    onClick={() => {
                      if (issue.blockIndex >= 0) jumpToBlock(editor, issue.blockIndex);
                    }}
                  >
                    [
                    {issue.severity === 'error'
                      ? t('document.a11yError', 'Error')
                      : issue.severity === 'warning'
                        ? t('document.a11yWarning', 'Warning')
                        : t('document.a11yTip', 'Tip')}
                    ] {issue.title}
                  </Button>
                  <span className="text-muted-foreground">
                    {' '}
                    — {issue.targetLabel}. {issue.guidance}
                  </span>
                  {issue.rule === 'missing-table-header' ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="ms-1 h-5 px-1 text-xs"
                      onClick={() => fixHeader(issue.path)}
                    >
                      {t('document.a11yFixHeader', 'Designate header row')}
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="text-xs font-medium">{t('document.a11yAltText', 'Alt text')}</h3>
          {targets.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {t('document.a11yNoObjects', 'No pictures, shapes, charts or tables yet.')}
            </p>
          ) : (
            <>
              <ChoiceSelect
                aria-label={t('document.a11yAltTarget', 'Object')}
                value={target?.index ?? 0}
                className="h-6 rounded border border-border bg-transparent text-xs"
                onValueChange={(event) => setTargetIndex(Number(event))}
              >
                {targets.map((entry) => (
                  <option key={entry.index} value={entry.index}>
                    {entry.label}
                    {entry.alt.decorative
                      ? ` (${t('document.a11yDecorative', 'Decorative')})`
                      : entry.alt.description
                        ? ''
                        : ` — ${t('document.a11yMissing', 'missing')}`}
                  </option>
                ))}
              </ChoiceSelect>
              <Input
                aria-label={t('document.a11yAltTitle', 'Alt text title')}
                placeholder={t('document.a11yAltTitle', 'Alt text title')}
                value={altTitle}
                className="h-6 text-xs"
                onChange={(event) => setAltTitle(event.target.value)}
              />
              <Textarea
                aria-label={t('document.a11yAltDescription', 'Alt text description')}
                placeholder={t('document.a11yAltDescription', 'Alt text description')}
                value={altDescription}
                rows={3}
                className="rounded border border-border bg-transparent px-1.5 py-1 text-xs"
                onChange={(event) => setAltDescription(event.target.value)}
              />
              <div className="flex flex-wrap items-center gap-2">
                <A11yToggle
                  label={t('document.a11yDecorative', 'Decorative')}
                  value={altDecorative}
                  onChange={setAltDecorative}
                />
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 px-1.5 text-xs"
                  onClick={generateAlt}
                >
                  {t('document.a11yGenerate', 'Generate description')}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-6 px-1.5 text-xs"
                  onClick={applyAlt}
                >
                  {t('document.a11yApplyAlt', 'Apply alt text')}
                </Button>
              </div>
            </>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="text-xs font-medium">{t('document.a11yHeadings', 'Heading structure')}</h3>
          {headings.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {t('document.a11yNoHeadings', 'No headings yet.')}
            </p>
          ) : (
            <nav aria-label={t('document.a11yHeadings', 'Heading structure')}>
              <ul className="flex flex-col">
                {headings.map((heading) => (
                  <li key={heading.blockIndex}>
                    <Button
                      variant="plain"
                      size="none"
                      type="button"
                      className="text-start text-xs underline-offset-2 hover:underline focus-visible:outline-(length:--ring-width)"
                      style={{ paddingInlineStart: `${heading.depth * 12}px` }}
                      onClick={() => jumpToBlock(editor, heading.blockIndex)}
                    >
                      H{heading.level} {heading.text || t('document.a11yEmptyHeading', '(empty)')}
                    </Button>
                  </li>
                ))}
              </ul>
            </nav>
          )}
          <h3 className="mt-1 text-xs font-medium">
            {t('document.a11yReadingOrder', 'Reading order')}
          </h3>
          <ol className="flex list-decimal flex-col ps-4 text-xs text-muted-foreground">
            {order.slice(0, 30).map((entry) => (
              <li key={`${entry.blockIndex}-${entry.kind}-${entry.label}`}>
                {entry.label}
                {entry.floating ? ` (${t('document.a11yFloating', 'floating')})` : ''}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
