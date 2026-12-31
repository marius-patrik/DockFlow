import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SetupChecklist } from '@/components/setup-checklist';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { downloadBackupExport } from '@/lib/backup/download-backup-export';
import { restoreBackupEntries } from '@/lib/backup/restore-backup-entries';
import { verifyBackupRestore } from '@/lib/backup/verify-backup-restore';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { reportCaughtError } from '@/lib/caught-error/report-caught-error';
import { requestConfirm } from '@/lib/confirm/request-confirm';
import { APP_VERSION } from '@/lib/help/app-version';
import { buildDiagnosticsBundle } from '@/lib/help/build-diagnostics-bundle';
import { contextualHelpTopic } from '@/lib/help/contextual-help';
import { filterHelpList } from '@/lib/help/filter-help-list';
import { loadWhatsNewSeenDate } from '@/lib/help/load-whats-new-seen-date';
import { markWhatsNewSeen } from '@/lib/help/mark-whats-new-seen';
import { PANEL_TUTORIALS, type TutorialProgress } from '@/lib/help/panel-tutorials';
import { parseTutorialProgress } from '@/lib/help/parse-tutorial-progress';
import { resolveWhatsNewTarget } from '@/lib/help/resolve-whats-new-target';
import { toggleTutorialStep } from '@/lib/help/toggle-tutorial-step';
import { tutorialProgress } from '@/lib/help/tutorial-progress';
import { unseenWhatsNewSinceDate } from '@/lib/help/unseen-whats-new-since-date';
import { WHATS_NEW, type WhatsNewTarget } from '@/lib/help/whats-new';
import { PRD_HELP_CORPUS } from '@/lib/help-search/prd-help-corpus';
import { openPanel, type PanelId } from '@/lib/layout';
import { requestSettingsField } from '@/lib/palette/settings-field-request';
import { useTRPCClient } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';

export type HelpSection = 'context' | 'tour' | 'setup' | 'whats-new' | 'docs' | 'about' | 'report';

const SECTIONS: HelpSection[] = [
  'context',
  'tour',
  'setup',
  'whats-new',
  'docs',
  'about',
  'report',
];

/**
 * Help centre (UX phases 4 + 10, §16): contextual explanation for the
 * active complex surface, guided tour replay, setup checklist, what's
 * new, about/version and report-a-problem with a redacted diagnostics
 * bundle. Opened by the `help.*` commands, the menubar Help menu and
 * the toolbar `?` affordance at the requested section.
 */
export function HelpCenterDialog({
  section,
  contextPanelId,
  onSectionChange,
  onOpenChange,
}: {
  section: HelpSection;
  /** Panel whose contextual topic the `context` section explains. */
  contextPanelId?: string | null;
  onSectionChange: (section: HelpSection) => void;
  onOpenChange: (open: boolean) => void;
}) {
  const { t, i18n } = useTranslation();
  const client = useTRPCClient();
  const activePanelId = useAppStore((state) => state.activePanelId);
  const openPanelCount = useAppStore((state) => state.panelIds.length);
  const [note, setNote] = useState('');
  const restoreInputRef = useRef<HTMLInputElement>(null);
  const [listQuery, setListQuery] = useState('');
  const [tutorials, setTutorials] = useState<TutorialProgress>(() =>
    parseTutorialProgress(readScopedMirror('dockflow-panel-tutorials-v1')),
  );
  const persistTutorials = (next: TutorialProgress) => {
    setTutorials(next);
    writeScopedMirror('dockflow-panel-tutorials-v1', JSON.stringify(next));
  };
  const bundle = useMemo(
    () =>
      buildDiagnosticsBundle({
        userAgent: navigator.userAgent,
        language: i18n.language,
        online: navigator.onLine,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        activePanelId,
        openPanelCount,
        note,
      }),
    [activePanelId, i18n.language, note, openPanelCount],
  );
  const bundleText = JSON.stringify(bundle, null, 2);
  const whatsNewEntries = filterHelpList(
    WHATS_NEW,
    listQuery,
    (entry) => `${entry.title} ${entry.surface} ${entry.date}`,
  );
  const docsEntries = filterHelpList(
    PRD_HELP_CORPUS,
    listQuery,
    (entry) => `${entry.title} ${entry.body}`,
  );
  const listFilter = (
    <div className="grid gap-2">
      <Input
        value={listQuery}
        onChange={(event) => setListQuery(event.target.value)}
        placeholder={t('help.filterPlaceholder')}
        aria-label={t('help.filterPlaceholder')}
        type="search"
      />
    </div>
  );
  const listEmpty = (
    <div className="grid justify-items-start gap-2">
      <p className="text-sm text-muted-foreground">{t('help.filterEmpty')}</p>
      <Button size="sm" variant="outline" onClick={() => setListQuery('')}>
        {t('help.clearFilter')}
      </Button>
    </div>
  );
  const topic = contextualHelpTopic(contextPanelId ?? activePanelId);
  const latestEntryDate = WHATS_NEW[0]?.date;
  const [unseenDates] = useState(
    () =>
      new Set(
        unseenWhatsNewSinceDate(WHATS_NEW, loadWhatsNewSeenDate()).map((entry) => entry.title),
      ),
  );
  useEffect(() => {
    if (section === 'whats-new') markWhatsNewSeen(WHATS_NEW);
  }, [section]);
  const updatedLabel = latestEntryDate
    ? new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(
        new Date(`${latestEntryDate}T00:00:00`),
      )
    : '';

  const openWhatsNewTarget = (target: WhatsNewTarget) => {
    if (target.kind === 'help') {
      onSectionChange(target.section as HelpSection);
      return;
    }
    onOpenChange(false);
    if (target.kind === 'settings') {
      requestSettingsField({ sectionId: target.sectionId, fieldKey: target.fieldKey });
      openPanel('settings');
    } else {
      openPanel(target.panelId as PanelId);
    }
  };

  const tourSteps: { title: string; body: string; actionLabel: string; action: () => void }[] = [
    {
      title: t('help.tourPaletteTitle', { defaultValue: 'Command palette' }),
      body: t('help.tourPaletteBody', {
        defaultValue: 'Every panel, command and file is one search away.',
      }),
      actionLabel: t('help.tryIt', { defaultValue: 'Try it' }),
      action: () => {
        onOpenChange(false);
        window.dispatchEvent(new CustomEvent('dockflow:open-palette'));
      },
    },
    {
      title: t('help.tourContextTitle', { defaultValue: 'Context menus' }),
      body: t('help.tourContextBody', {
        defaultValue:
          'Right-click anything — a file, a tab, a shell element — for actions on exactly that thing, including Remove and Configure.',
      }),
      actionLabel: t('help.tryIt', { defaultValue: 'Try it' }),
      action: () => onOpenChange(false),
    },
    {
      title: t('help.tourProfilesTitle', { defaultValue: 'Profiles' }),
      body: t('help.tourProfilesBody', {
        defaultValue:
          'Switch the whole look and layout — Dockflow, VS Code, macOS, Windows, ChatGPT — each profile keeps its own settings.',
      }),
      actionLabel: t('help.openSettings', { defaultValue: 'Open Settings' }),
      action: () => {
        onOpenChange(false);
        openPanel('settings');
      },
    },
    {
      title: t('help.tourHostsTitle', { defaultValue: 'SSH hosts' }),
      body: t('help.tourHostsBody', {
        defaultValue:
          'Point the workspace at your Mac, desktop or a server from the host switcher in the status bar.',
      }),
      actionLabel: t('help.tryIt', { defaultValue: 'Try it' }),
      action: () => onOpenChange(false),
    },
  ];

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('help.title', { defaultValue: 'Help' })}</DialogTitle>
          <DialogDescription>
            {t('help.subtitle', {
              defaultValue: 'Tour, setup, what is new, and reporting a problem.',
            })}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-1" role="tablist" aria-label={t('help.title')}>
          {SECTIONS.map((id) => (
            <Button
              key={id}
              size="sm"
              variant={section === id ? 'secondary' : 'ghost'}
              role="tab"
              aria-selected={section === id}
              onClick={() => onSectionChange(id)}
            >
              {t(`help.section.${id}`, { defaultValue: id })}
            </Button>
          ))}
        </div>
        <div className="max-h-[60vh] overflow-y-auto">
          {section === 'context' ? (
            topic ? (
              <div className="grid gap-3" data-contextual-help={topic.panelId}>
                <div className="grid gap-1">
                  <p className="text-base font-semibold">
                    {t(`help.context.${topic.panelId}.title`)}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {t(`help.context.${topic.panelId}.summary`)}
                  </p>
                </div>
                <ul className="grid gap-2">
                  {Array.from({ length: topic.pointCount }, (_, index) => `point${index + 1}`).map(
                    (pointKey) => (
                      <li
                        key={pointKey}
                        className="rounded-lg border border-border p-3 text-sm text-muted-foreground"
                      >
                        {t(`help.context.${topic.panelId}.${pointKey}`)}
                      </li>
                    ),
                  )}
                </ul>
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      onOpenChange(false);
                      openPanel(topic.panelId);
                    }}
                  >
                    {t('help.contextOpen', {
                      surface: t(`help.context.${topic.panelId}.title`),
                    })}
                  </Button>
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{t('help.contextEmpty')}</p>
            )
          ) : null}
          {section === 'tour' ? (
            <div className="grid gap-3">
              <ol className="grid gap-3">
                {tourSteps.map((step, index) => (
                  <li
                    key={step.title}
                    className="flex items-start justify-between gap-4 rounded-lg border border-border p-3"
                  >
                    <div>
                      <p className="text-sm font-medium">
                        {index + 1}. {step.title}
                      </p>
                      <p className="text-sm text-muted-foreground">{step.body}</p>
                    </div>
                    <Button size="sm" variant="outline" onClick={step.action}>
                      {step.actionLabel}
                    </Button>
                  </li>
                ))}
              </ol>
              <div className="grid gap-2">
                <p className="text-sm font-semibold">{t('help.tutorialTitle')}</p>
                <p className="text-sm text-muted-foreground">{t('help.tutorialHint')}</p>
                {PANEL_TUTORIALS.map((tutorial) => {
                  const summary = tutorialProgress(tutorial, tutorials);
                  const doneIds = new Set(tutorials[tutorial.panelId] ?? []);
                  return (
                    <div
                      key={tutorial.panelId}
                      className="grid gap-2 rounded-lg border border-border p-3"
                      data-panel-tutorial={tutorial.panelId}
                    >
                      <div className="flex items-center justify-between gap-4">
                        <p className="text-sm font-medium">
                          {t(`help.context.${tutorial.panelId}.title`)}
                        </p>
                        <p className="text-xs text-muted-foreground" role="status">
                          {summary.complete
                            ? t('help.tutorialComplete')
                            : t('help.tutorialProgress', {
                                done: summary.done,
                                total: summary.total,
                              })}
                        </p>
                      </div>
                      <ol className="grid gap-1">
                        {tutorial.stepIds.map((stepId) => (
                          <li key={stepId}>
                            <label className="flex items-start gap-2 text-sm text-muted-foreground">
                              <Checkbox
                                className="mt-0.5"
                                checked={doneIds.has(stepId)}
                                aria-label={t('help.tutorialStepDone')}
                                onCheckedChange={() =>
                                  persistTutorials(
                                    toggleTutorialStep(tutorials, tutorial.panelId, stepId),
                                  )
                                }
                              />
                              <span>{t(`help.context.${tutorial.panelId}.${stepId}`)}</span>
                            </label>
                          </li>
                        ))}
                      </ol>
                      <div className="flex justify-end gap-2">
                        {summary.done > 0 ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              persistTutorials({ ...tutorials, [tutorial.panelId]: [] })
                            }
                          >
                            {t('help.tutorialReset')}
                          </Button>
                        ) : null}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            onOpenChange(false);
                            openPanel(tutorial.panelId);
                          }}
                        >
                          {t('help.contextOpen', {
                            surface: t(`help.context.${tutorial.panelId}.title`),
                          })}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
          {section === 'setup' ? <SetupChecklist dismissible={false} /> : null}
          {section === 'whats-new' ? (
            <div className="grid gap-3">
              {listFilter}
              {whatsNewEntries.length === 0 ? listEmpty : null}
              <ul className="grid gap-3">
                {whatsNewEntries.map((entry) => {
                  const target = resolveWhatsNewTarget(entry);
                  return (
                    <li
                      key={`${entry.date}-${entry.title}`}
                      className="flex items-start justify-between gap-4"
                    >
                      <div className="grid gap-0.5">
                        <p className="text-sm font-medium">
                          {unseenDates.has(entry.title) ? (
                            <span className="me-1.5 rounded-full bg-accent px-1.5 py-0.5 text-xs font-semibold text-accent-foreground">
                              {t('help.whatsNewNew', { defaultValue: 'New' })}
                            </span>
                          ) : null}
                          {entry.title}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {entry.date} · {entry.surface}
                        </p>
                      </div>
                      {target ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openWhatsNewTarget(target)}
                        >
                          {t('help.whatsNewOpen')}
                        </Button>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
          {section === 'docs' ? (
            <div className="grid gap-3">
              {listFilter}
              {docsEntries.length === 0 ? listEmpty : null}
              <ul className="grid gap-3">
                {docsEntries.map((entry) => (
                  <li key={entry.title} className="grid gap-0.5">
                    <p className="text-sm font-medium">{entry.title}</p>
                    {entry.body ? (
                      <p className="text-xs text-muted-foreground">{entry.body}</p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {section === 'about' ? (
            <div className="grid gap-2 text-sm">
              <p className="text-base font-semibold">Dockflow {APP_VERSION}</p>
              <p className="text-xs text-muted-foreground">
                {t('help.aboutVersionUpdated', { version: APP_VERSION, date: updatedLabel })}
              </p>
              <p className="text-muted-foreground">
                {t('help.aboutBody', {
                  defaultValue:
                    'Desktop-style workspace: panels for code, documents, sheets, media and agents, fully customisable through profiles, themes and shell layout.',
                })}
              </p>
            </div>
          ) : null}
          {section === 'report' ? (
            <div className="grid gap-3">
              <p className="text-sm text-muted-foreground">
                {t('help.reportBody', {
                  defaultValue:
                    'Preview the diagnostics bundle before sharing it. It holds environment and surface state only — no account, paths, settings or tokens.',
                })}
              </p>
              <Textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder={t('help.reportNote', {
                  defaultValue: 'What happened? What did you expect?',
                })}
                aria-label={t('help.reportNote', {
                  defaultValue: 'What happened? What did you expect?',
                })}
              />
              <pre className="max-h-48 overflow-auto rounded-lg border border-border bg-muted p-3 text-xs">
                {bundleText}
              </pre>
              <div className="flex justify-end gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const url = URL.createObjectURL(
                      new Blob([bundleText], { type: 'application/json' }),
                    );
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = 'dockflow-diagnostics.json';
                    link.click();
                    URL.revokeObjectURL(url);
                  }}
                >
                  {t('help.downloadDiagnostics', { defaultValue: 'Download diagnostics' })}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    fireAndForget(
                      'download backup export',
                      (async () => {
                        let server: unknown;
                        let serverCount = 0;
                        try {
                          const exported = await client.backup.exportWorkspace.query();
                          server = exported.server;
                          serverCount = exported.count;
                        } catch (error) {
                          reportCaughtError('export workspace backup section', error);
                          server = undefined;
                        }
                        const count = downloadBackupExport(server);
                        toast.add({
                          title:
                            serverCount > 0
                              ? t('dataLoss.backupServerIncluded', { count: serverCount })
                              : t('help.backupExported', {
                                  defaultValue:
                                    'Backup exported — {{count}} local entries, secrets excluded',
                                  count,
                                }),
                        });
                      })(),
                    );
                  }}
                >
                  {t('help.exportBackup', { defaultValue: 'Export backup' })}
                </Button>
                <input
                  ref={restoreInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  aria-label={t('help.restoreBackup', { defaultValue: 'Restore backup' })}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (!file) return;
                    fireAndForget(
                      'restore backup file',
                      file.text().then(async (text) => {
                        const verified = verifyBackupRestore(text);
                        if (!verified.ok) {
                          toast.add({
                            type: 'error',
                            title: t('help.backupRestoreInvalid', {
                              defaultValue:
                                'That file is not a Dockflow backup — nothing was restored',
                            }),
                          });
                          return;
                        }
                        const confirmed = await requestConfirm({
                          title: t('help.backupRestoreConfirmTitle', {
                            defaultValue: 'Restore this backup?',
                          }),
                          description: t('help.backupRestoreConfirmBody', {
                            defaultValue:
                              '{{count}} local entries from {{date}} replace the current ones, then Dockflow reloads to apply them. Secret and foreign keys in the file are refused.',
                            count: verified.entries.length,
                            date: verified.exportedAt.slice(0, 10) || file.name,
                          }),
                          actionLabel: t('help.restoreBackup', {
                            defaultValue: 'Restore backup',
                          }),
                        });
                        if (!confirmed) return;
                        if (verified.server) {
                          await client.backup.importWorkspace.mutate(
                            verified.server as Parameters<
                              typeof client.backup.importWorkspace.mutate
                            >[0],
                          );
                        }
                        const count = restoreBackupEntries(localStorage, verified.entries);
                        toast.add({
                          title: t('help.backupRestored', {
                            defaultValue: 'Backup restored — {{count}} local entries',
                            count,
                          }),
                        });
                        window.location.reload();
                      }),
                    );
                  }}
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => restoreInputRef.current?.click()}
                >
                  {t('help.restoreBackup', { defaultValue: 'Restore backup' })}
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    fireAndForget(
                      'copy diagnostics bundle',
                      navigator.clipboard.writeText(bundleText).then(() =>
                        toast.add({
                          title: t('help.diagnosticsCopied', {
                            defaultValue: 'Diagnostics copied',
                          }),
                        }),
                      ),
                    );
                  }}
                >
                  {t('help.copyDiagnostics', { defaultValue: 'Copy diagnostics' })}
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
