import { useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Play,
  RefreshCw,
  X,
} from '@/components/AnimatedIcon';
import { NumericInput } from '@/components/numeric-input';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { useSession } from '@/lib/auth-client';
import { openPanel } from '@/lib/layout';
import { omitUndefined } from '@/lib/omit-undefined';
import { requestLineReveal } from '@/lib/request-line-reveal';
import { useTRPC } from '@/lib/trpc';
import {
  buildTestCommand,
  buildTestOutputLines,
  countByStatus,
  DEFAULT_TESTING_PREFS,
  filterTestTree,
  gutterDecoration,
  inlineResultText,
  normalizeTestingPrefs,
  parseTestDeclarations,
  rollupStatus,
  shouldContinuousRun,
  sortTestTree,
  TEST_DISCOVERY_QUERY,
  type TestingPrefs,
  type TestNode,
  type TestRunMode,
  type TestRunner,
} from '@dockflow/plugin-code/functions/vscode-testing';
import { useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Play,
  RefreshCw,
  X,
} from '@/components/AnimatedIcon';
import { getCodeHost } from '../code-host/get-code-host';

const PREFS_KEY = 'dockflow-vscode-testing-prefs-v1';
const RUNNERS: TestRunner[] = ['bun', 'vitest', 'jest', 'node'];

function loadPrefs(): TestingPrefs {
  try {
    return normalizeTestingPrefs(JSON.parse(readScopedMirror(PREFS_KEY) ?? 'null'));
  } catch {
    return DEFAULT_TESTING_PREFS;
  }
}

function runInTerminal(command: string) {
  getCodeHost().openPanel('terminal');
  window.dispatchEvent(new CustomEvent('dockflow:terminal-run', { detail: { command } }));
}

// Testing view (VS Code §13): discovered tree, run/debug/profile per
// node in the terminal, continuous toggle, @failed filter; adjustable
// prefs persist locally; only observed statuses are shown.
export function TestingView() {
  const { t } = useTranslation();
  const host = getCodeHost();
  const trpc = host.useTrpc();
  const { data: session } = host.useSession();
  const openFile = host.useOpenFile();
  const dirtyFiles = host.useDirtyFiles();
  const [prefs, setPrefs] = useState<TestingPrefs>(loadPrefs);
  const [filter, setFilter] = useState('');
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [showOptions, setShowOptions] = useState(false);
  const [lastCommand, setLastCommand] = useState('');
  const lastRunAt = useRef(0);

  const updatePrefs = (patch: Partial<TestingPrefs>) =>
    setPrefs((prev) => {
      const next = normalizeTestingPrefs({ ...prev, ...patch });
      try {
        writeScopedMirror(PREFS_KEY, JSON.stringify(next));
      } catch {
        // storage unavailable: prefs stay session-local
      }
      return next;
    });

  const discovery = useQuery({
    ...trpc.files.search.queryOptions({
      query: TEST_DISCOVERY_QUERY,
      options: { regex: true, maxResults: 2000, useIgnoreFiles: true },
    }),
    enabled: Boolean(session),
  });

  const allNodes = useMemo(
    () => parseTestDeclarations(discovery.data?.results ?? []),
    [discovery.data],
  );
  const tree = useMemo(
    () => sortTestTree(filterTestTree(allNodes, filter), prefs.sortBy),
    [allNodes, filter, prefs.sortBy],
  );
  const counts = useMemo(() => countByStatus(allNodes), [allNodes]);
  const outputLines = useMemo(
    () => buildTestOutputLines(allNodes, lastCommand || undefined),
    [allNodes, lastCommand],
  );
  const total = counts.passed + counts.failed + counts.skipped + counts.unknown;

  const runNode = (node: TestNode | null, mode: TestRunMode) => {
    lastRunAt.current = Date.now();
    const command = buildTestCommand(
      omitUndefined({
        runner: prefs.runner,
        mode,
        path: node?.path,
        name: node && node.kind !== 'file' ? node.label : undefined,
        extraArgs: prefs.extraArgs,
      }),
    );
    setLastCommand(command);
    runInTerminal(command);
  };

  // Continuous run: a test file becoming dirty re-runs it (debounced).
  const dirtyKey = Object.keys(dirtyFiles)
    .filter((k) => dirtyFiles[k])
    .sort()
    .join('\n');
  useEffect(() => {
    if (!prefs.continuousRun) return;
    const changed = dirtyKey.split('\n').filter(Boolean).at(-1);
    if (!changed) return;
    const timer = setTimeout(() => {
      if (
        shouldContinuousRun({
          enabled: prefs.continuousRun,
          changedPath: changed,
          now: Date.now(),
          lastRunAt: lastRunAt.current,
          debounceMs: prefs.debounceMs,
        })
      ) {
        lastRunAt.current = Date.now();
        const command = buildTestCommand(
          omitUndefined({
            runner: prefs.runner,
            mode: 'run' as const,
            path: changed,
            extraArgs: prefs.extraArgs,
          }),
        );
        setLastCommand(command);
        runInTerminal(command);
      }
    }, prefs.debounceMs);
    return () => clearTimeout(timer);
  }, [dirtyKey, prefs.continuousRun, prefs.debounceMs, prefs.runner, prefs.extraArgs]);

  const toggle = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const renderNode = (node: TestNode, depth: number) => {
    const status = rollupStatus(node);
    const isCollapsed = collapsed.has(node.id);
    return (
      <div key={node.id}>
        <div
          className="group flex min-w-0 items-center gap-1 rounded px-1 py-0.5 text-xs hover:bg-accent"
          style={{ paddingInlineStart: depth * prefs.indentPx + 4 }}
        >
          {node.children.length > 0 ? (
            <Button
              variant="plain"
              size="none"
              type="button"
              aria-expanded={!isCollapsed}
              aria-label={node.label}
              onClick={() => toggle(node.id)}
              className="shrink-0 text-muted-foreground"
            >
              {isCollapsed ? (
                <ChevronRight className="size-3.5 rtl:-scale-x-100" />
              ) : (
                <ChevronDown className="size-3.5" />
              )}
            </Button>
          ) : (
            <span className="size-3.5 shrink-0" />
          )}
          {(() => {
            const gutter = gutterDecoration(status);
            const cls = `size-3.5 shrink-0 ${gutter.className}`;
            return gutter.icon === 'passed' ? (
              <Check className={cls} />
            ) : gutter.icon === 'failed' || gutter.icon === 'skipped' ? (
              <X className={cls} />
            ) : gutter.icon === 'running' ? (
              <Clock className={cls} />
            ) : (
              <Play className={cls} />
            );
          })()}
          <Button
            variant="plain"
            size="none"
            type="button"
            className={cn(
              'min-w-0 flex-1 truncate text-start',
              node.kind === 'file' && 'font-medium',
              status === 'skipped' && 'text-muted-foreground line-through',
            )}
            onClick={() => {
              openFile(node.path);
              if (node.line) requestLineReveal(node.path, node.line);
            }}
          >
            {node.label}
          </Button>
          {prefs.showInlineResults && inlineResultText(node, prefs.showDurations) ? (
            <span className="max-w-40 shrink-0 truncate text-muted-foreground">
              {inlineResultText(node, prefs.showDurations)}
            </span>
          ) : null}
          <span className="hidden shrink-0 items-center gap-0.5 group-hover:flex">
            {(['run', 'debug', 'profile'] as TestRunMode[]).map((mode) => (
              <Tip key={mode} content={t(`testingView.${mode}`)}>
                <Button
                  variant="ghost"
                  size="default"
                  type="button"
                  aria-label={`${t(`testingView.${mode}`)}: ${node.label}`}
                  onClick={() => runNode(node, mode)}
                  className="rounded px-1 text-caption text-muted-foreground hover:bg-background hover:text-foreground"
                >
                  {mode === 'run' ? <Play className="size-3.5" /> : t(`testingView.${mode}Short`)}
                </Button>
              </Tip>
            ))}
          </span>
        </div>
        {!isCollapsed ? node.children.map((child) => renderNode(child, depth + 1)) : null}
      </div>
    );
  };

  if (!session) {
    return <p className="px-2 py-2 text-xs text-muted-foreground">{t('signInRequired')}</p>;
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-1 px-2 py-1">
        <Tip content={t('testingView.runAll')}>
          <Button
            variant="ghost"
            size="icon-sm"
            type="button"
            aria-label={t('testingView.runAll')}
            onClick={() => runNode(null, 'run')}
            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <Play className="size-4" />
          </Button>
        </Tip>
        <Tip content={t('testingView.refresh')}>
          <Button
            variant="ghost"
            size="icon-sm"
            type="button"
            aria-label={t('testingView.refresh')}
            onClick={() => void discovery.refetch()}
            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <RefreshCw className="size-4" />
          </Button>
        </Tip>
        <Tip content={t('testingView.continuousRun')}>
          <Button
            variant="secondary"
            size="default"
            type="button"
            aria-pressed={prefs.continuousRun}
            onClick={() => updatePrefs({ continuousRun: !prefs.continuousRun })}
            className={cn(
              'rounded px-1.5 py-1 text-caption text-muted-foreground hover:bg-accent',
              prefs.continuousRun &&
                'bg-accent text-accent-foreground outline outline-(length:--border-width) outline-ring',
            )}
          >
            {t('testingView.continuousShort')}
          </Button>
        </Tip>
        <Button
          variant="ghost"
          size="default"
          type="button"
          aria-expanded={showOptions}
          onClick={() => setShowOptions((v) => !v)}
          className="ms-auto rounded px-1.5 py-1 text-caption text-muted-foreground hover:bg-accent"
        >
          {prefs.runner}
        </Button>
      </div>
      <div className="shrink-0 px-2 pb-1">
        <Input
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder={t('testingView.filterPlaceholder')}
          aria-label={t('testingView.filterPlaceholder')}
          className="h-7 text-xs"
        />
      </div>
      {showOptions ? (
        <div className="flex shrink-0 flex-col gap-1.5 px-2 pb-2 text-xs">
          <label htmlFor="testing-runner" className="flex items-center justify-between gap-2">
            {t('testingView.runner')}
            <select
              id="testing-runner"
              value={prefs.runner}
              onChange={(event) => updatePrefs({ runner: event.target.value as TestRunner })}
              className="rounded border border-border bg-background px-1 py-0.5"
            >
              {RUNNERS.map((runner) => (
                <option key={runner} value={runner}>
                  {runner}
                </option>
              ))}
            </select>
          </label>
          <label htmlFor="testing-extra-args" className="flex items-center justify-between gap-2">
            {t('testingView.extraArgs')}
            <Input
              id="testing-extra-args"
              value={prefs.extraArgs}
              onChange={(event) => updatePrefs({ extraArgs: event.target.value })}
              className="h-7 w-36 text-xs"
            />
          </label>
          <div className="flex items-center justify-between gap-2">
            {t('testingView.debounceMs')}
            <NumericInput
              min={100}
              max={10000}
              step={100}
              unit="ms"
              id="testing-debounce"
              aria-label={t('testingView.debounceMs')}
              value={prefs.debounceMs}
              onChange={(debounceMs) => updatePrefs({ debounceMs })}
              className="h-7 w-24 text-xs"
            />
          </div>
          <label htmlFor="testing-sort" className="flex items-center justify-between gap-2">
            {t('testingView.sortBy')}
            <select
              id="testing-sort"
              value={prefs.sortBy}
              onChange={(event) =>
                updatePrefs({ sortBy: event.target.value as TestingPrefs['sortBy'] })
              }
              className="rounded border border-border bg-background px-1 py-0.5"
            >
              <option value="path">{t('testingView.sortPath')}</option>
              <option value="status">{t('testingView.sortStatus')}</option>
            </select>
          </label>
          <div className="flex items-center justify-between gap-2">
            {t('testingView.indentPx')}
            <NumericInput
              min={8}
              max={32}
              step={1}
              unit="px"
              id="testing-indent"
              aria-label={t('testingView.indentPx')}
              value={prefs.indentPx}
              onChange={(indentPx) => updatePrefs({ indentPx })}
              className="h-7 w-24 text-xs"
            />
          </div>
          <label htmlFor="testing-durations" className="flex items-center justify-between gap-2">
            {t('testingView.showDurations')}
            <input
              type="checkbox"
              id="testing-durations"
              checked={prefs.showDurations}
              onChange={(event) => updatePrefs({ showDurations: event.target.checked })}
            />
          </label>
          <label htmlFor="testing-inline" className="flex items-center justify-between gap-2">
            {t('testingView.showInlineResults')}
            <input
              type="checkbox"
              id="testing-inline"
              checked={prefs.showInlineResults}
              onChange={(event) => updatePrefs({ showInlineResults: event.target.checked })}
            />
          </label>
          <label htmlFor="testing-output" className="flex items-center justify-between gap-2">
            {t('testingView.showOutputPanel')}
            <input
              type="checkbox"
              id="testing-output"
              checked={prefs.showOutputPanel}
              onChange={(event) => updatePrefs({ showOutputPanel: event.target.checked })}
            />
          </label>
        </div>
      ) : null}
      <p className="shrink-0 px-2 pb-1 text-caption text-muted-foreground" aria-live="polite">
        {discovery.isLoading
          ? t('testingView.discovering')
          : t('testingView.summary', { total, skipped: counts.skipped })}
        {discovery.data?.truncated ? ` ${t('testingView.truncated')}` : ''}
      </p>
      <ScrollArea className="min-h-0 flex-1 px-1 pb-2">
        {tree.length === 0 && !discovery.isLoading ? (
          <p className="px-1 py-2 text-xs text-muted-foreground">{t('testingView.empty')}</p>
        ) : (
          tree.map((node) => renderNode(node, 0))
        )}
      </ScrollArea>
      {prefs.showOutputPanel ? (
        <section
          aria-label={t('testingView.output')}
          className="max-h-36 shrink-0 overflow-auto border-t border-border px-2 py-1"
        >
          <p className="text-caption font-medium text-muted-foreground">
            {t('testingView.output')}
          </p>
          <pre className="font-mono text-caption whitespace-pre-wrap">
            {outputLines.map((line) => (
              <span
                key={line.id}
                className={cn(
                  'block',
                  line.level === 'passed' && 'text-success',
                  line.level === 'failed' && 'text-destructive',
                  line.level === 'skipped' && 'text-muted-foreground',
                  line.level === 'command' && 'text-foreground',
                )}
              >
                {line.text}
              </span>
            ))}
          </pre>
        </section>
      ) : null}
    </div>
  );
}
