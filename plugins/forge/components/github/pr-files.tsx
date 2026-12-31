import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { buildDiffTree } from '@dockflow/plugin-forge/functions/build-diff-tree';
import { filterWhitespaceOnly } from '@dockflow/plugin-forge/functions/filter-whitespace-only';
import { parsePatch } from '@dockflow/plugin-forge/functions/parse-patch';
import { splitRows } from '@dockflow/plugin-forge/functions/split-rows';
import { viewedProgress } from '@dockflow/plugin-forge/functions/viewed-progress';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import { ChevronDown, ChevronRight, FileDiff, Folder } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { DiffLine, DiffTreeNode, ViewedState } from '../../functions/github-diff';
import { getForgeHost } from '../forge-host/get-forge-host';
import { githubErrorToast } from './shared';

/**
 * Full PR diff view (Repository parity slice 20): split/unified,
 * ignore-whitespace, file tree with filter, per-file viewed
 * checkboxes synced through markFileAsViewed, collapse on viewed.
 * Rendering is pure over packages/client/src/lib/github-diff; the server owns the
 * viewed state so it matches github.com.
 */

export type Translate = ReturnType<typeof useTranslation>['t'];

/** Localise a GitHub file-status value; unknown values pass through raw. */
export function prFileStatusLabel(t: Translate, value: string) {
  const known: Record<string, string> = {
    added: 'Added',
    modified: 'Modified',
    removed: 'Removed',
    renamed: 'Renamed',
    copied: 'Copied',
    changed: 'Changed',
    unchanged: 'Unchanged',
  };
  const key = known[value];
  return key ? t(`repository.prFiles.status${key}`) : value;
}

export interface PrDiffFile {
  filename: string;
  status: string;
  additions: number;
  deletions: number;
  patch: string | null;
}

function lineClass(kind: DiffLine['kind']): string {
  if (kind === 'add') return 'bg-success/10';
  if (kind === 'delete') return 'bg-destructive/10';
  if (kind === 'hunk') return 'bg-info/10 text-info';
  return '';
}

function UnifiedHunk({ lines }: { lines: DiffLine[] }) {
  return (
    <pre className="overflow-x-auto font-mono text-caption leading-prose">
      {lines.map((line) => (
        <div
          key={`${line.kind}:${line.oldLine ?? ''}:${line.newLine ?? ''}:${line.text}`}
          className={cn('flex', lineClass(line.kind))}
        >
          <span className="w-10 shrink-0 select-none pe-1 text-end text-muted-foreground/70">
            {line.oldLine ?? ''}
          </span>
          <span className="w-10 shrink-0 select-none pe-2 text-end text-muted-foreground/70">
            {line.newLine ?? ''}
          </span>
          <span className="whitespace-pre">
            {line.kind === 'add'
              ? '+'
              : line.kind === 'delete'
                ? '−'
                : line.kind === 'context'
                  ? ' '
                  : ''}
            {line.text || ' '}
          </span>
        </div>
      ))}
    </pre>
  );
}

function SplitHunk({
  hunk,
  ignoreWhitespace,
}: {
  hunk: ReturnType<typeof parsePatch>[number];
  ignoreWhitespace: boolean;
}) {
  const rows = splitRows(hunk).filter((row) => !ignoreWhitespace || !row.whitespaceOnly);
  const cell = (line: DiffLine | null, side: 'left' | 'right') => (
    <span className={cn('flex min-w-0 flex-1', line ? lineClass(line.kind) : 'bg-muted/30')}>
      <span className="w-10 shrink-0 select-none pe-2 text-end text-muted-foreground/70">
        {side === 'left' ? (line?.oldLine ?? '') : (line?.newLine ?? '')}
      </span>
      <span className="overflow-x-auto whitespace-pre">{line ? line.text || ' ' : ' '}</span>
    </span>
  );
  return (
    <pre className="font-mono text-caption leading-prose">
      {rows.map((row) =>
        row.left && row.left === row.right && row.left.kind !== 'context' ? (
          <div key={`span:${row.left?.text}`} className={cn('px-2', lineClass(row.left.kind))}>
            {row.left.text}
          </div>
        ) : (
          <div key={`row:${row.left?.oldLine ?? ''}:${row.right?.newLine ?? ''}`} className="flex">
            {cell(row.left, 'left')}
            <span className="w-px shrink-0 bg-border" />
            {cell(row.right, 'right')}
          </div>
        ),
      )}
    </pre>
  );
}

function TreeNode({
  node,
  depth,
  selected,
  states,
  onSelect,
}: {
  node: DiffTreeNode;
  depth: number;
  selected: string | null;
  states: Record<string, ViewedState | undefined>;
  onSelect: (filename: string) => void;
}) {
  const [open, setOpen] = useState(true);
  if (node.file) {
    const viewed =
      states[node.file.filename] === 'VIEWED' || states[node.file.filename] === 'DISMISSED';
    return (
      <Button
        variant="secondary"
        size="sm"
        type="button"
        onClick={() => onSelect(node.file?.filename ?? node.path)}
        aria-current={selected === node.file.filename || undefined}
        data-highlight-active={selected === node.file.filename || undefined}
        className={cn(
          'flex w-full min-w-0 items-center gap-1 rounded px-1 py-0.5 text-start text-xs hover:bg-accent',
          selected === node.file.filename && 'font-medium',
          viewed && 'text-muted-foreground',
        )}
        style={{ paddingInlineStart: `${depth * 12 + 4}px` }}
      >
        <FileDiff className="size-3.5 shrink-0" />
        <span className={cn('min-w-0 flex-1 truncate font-mono', viewed && 'line-through')}>
          {node.name}
        </span>
        <span className="shrink-0 text-mini">
          <span className="text-success">+{node.file.additions}</span>{' '}
          <span className="text-destructive">−{node.file.deletions}</span>
        </span>
      </Button>
    );
  }
  return (
    <div>
      <Button
        variant="row"
        size="sm"
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full min-w-0 items-center gap-1 rounded px-1 py-0.5 text-start text-xs text-muted-foreground hover:bg-accent"
        style={{ paddingInlineStart: `${depth * 12 + 4}px` }}
      >
        {open ? (
          <ChevronDown className="size-3.5 shrink-0" />
        ) : (
          <ChevronRight className="size-3.5 shrink-0 rtl:-scale-x-100" />
        )}
        <Folder className="size-3.5 shrink-0" />
        <span className="min-w-0 flex-1 truncate font-mono">{node.name}</span>
        <span className="shrink-0 text-mini">
          <span className="text-success">+{node.additions}</span>{' '}
          <span className="text-destructive">−{node.deletions}</span>
        </span>
      </Button>
      {open
        ? node.children.map((child) => (
            <TreeNode
              key={child.path}
              node={child}
              depth={depth + 1}
              selected={selected}
              states={states}
              onSelect={onSelect}
            />
          ))
        : null}
    </div>
  );
}

export function PrFiles({
  owner,
  repo,
  number,
  files,
  renderFileFooter,
}: {
  owner: string;
  repo: string;
  number: number;
  files: PrDiffFile[];
  renderFileFooter?: (file: PrDiffFile) => React.ReactNode;
}) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<'unified' | 'split'>('unified');
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(false);
  const [filter, setFilter] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const viewed = useQuery(
    trpc.integrations.githubPrViewedFiles.queryOptions({ owner, repo, number }),
  );
  const setViewed = useMutation(
    trpc.integrations.githubPrSetFileViewed.mutationOptions({
      onSuccess: () => void queryClient.invalidateQueries(trpc.integrations.pathFilter()),
      onError: githubErrorToast(t('repository.prFiles.couldNotUpdateViewed')),
    }),
  );
  const states = (viewed.data?.states ?? {}) as Record<string, ViewedState | undefined>;
  const progress = viewedProgress(
    files.map((file) => file.filename),
    states,
  );
  const visible = useMemo(
    () =>
      filter.trim()
        ? files.filter((file) => file.filename.toLowerCase().includes(filter.trim().toLowerCase()))
        : files,
    [files, filter],
  );
  const tree = useMemo(() => buildDiffTree(visible), [visible]);

  const toggleViewed = (file: PrDiffFile, checked: boolean) => {
    setCollapsed((current) => ({ ...current, [file.filename]: checked }));
    setViewed.mutate({ owner, repo, number, path: file.filename, viewed: checked });
  };

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="inline-flex overflow-hidden rounded-md border border-border">
          {(['unified', 'split'] as const).map((value) => (
            <Button
              variant="secondary"
              size="default"
              key={value}
              type="button"
              aria-pressed={mode === value}
              data-highlight-active={mode === value || undefined}
              onClick={() => setMode(value)}
              className={cn('px-2 py-1 hover:bg-accent', mode === value && 'font-medium')}
            >
              {t(`repository.prFiles.${value}`)}
            </Button>
          ))}
        </span>
        <label className="inline-flex items-center gap-1.5">
          <input
            type="checkbox"
            checked={ignoreWhitespace}
            onChange={(event) => setIgnoreWhitespace(event.target.checked)}
          />
          {t('repository.prFiles.ignoreWhitespace')}
        </label>
        <span className="text-muted-foreground">
          {t('repository.prFiles.viewedProgress', {
            viewed: progress.viewed,
            total: progress.total,
            percent: progress.percent,
          })}
        </span>
        <span className="h-1.5 w-24 overflow-hidden rounded-full bg-muted" aria-hidden>
          <span className="block h-full bg-success" style={{ width: `${progress.percent}%` }} />
        </span>
        <Input
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder={t('repository.prFiles.filterPlaceholder')}
          aria-label={t('repository.prFiles.filterAria')}
          className="ms-auto h-7 w-44 text-xs"
        />
      </div>
      <div className="grid min-w-0 gap-2 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <nav
          aria-label={t('repository.prFiles.changedFiles')}
          className="max-h-[32rem] overflow-auto rounded-md border border-border p-1"
        >
          {tree.map((node) => (
            <TreeNode
              key={node.path}
              node={node}
              depth={0}
              selected={selected}
              states={states}
              onSelect={(filename) => {
                setSelected(filename);
                setCollapsed((current) => ({ ...current, [filename]: false }));
                document
                  .getElementById(`pr-file-${filename}`)
                  ?.scrollIntoView({ block: 'start', behavior: 'smooth' });
              }}
            />
          ))}
          {visible.length === 0 ? (
            <p className="px-2 py-1 text-xs text-muted-foreground">
              {t('repository.prFiles.noFilesMatch')}
            </p>
          ) : null}
        </nav>
        <div className="grid min-w-0 content-start gap-2">
          {visible.map((file) => {
            const isViewed =
              states[file.filename] === 'VIEWED' || states[file.filename] === 'DISMISSED';
            const isCollapsed = collapsed[file.filename] ?? isViewed;
            const hunks = file.patch ? parsePatch(file.patch) : [];
            return (
              <div
                key={file.filename}
                id={`pr-file-${file.filename}`}
                className="grid min-w-0 gap-0 overflow-hidden rounded-md border border-border"
              >
                <div className="flex min-w-0 items-center gap-2 border-b border-border bg-muted/40 px-3 py-1.5 text-xs">
                  <Button
                    variant="plain"
                    size="none"
                    type="button"
                    aria-expanded={!isCollapsed}
                    aria-label={t(
                      isCollapsed
                        ? 'repository.prFiles.expandFile'
                        : 'repository.prFiles.collapseFile',
                      { filename: file.filename },
                    )}
                    onClick={() =>
                      setCollapsed((current) => ({ ...current, [file.filename]: !isCollapsed }))
                    }
                    className="shrink-0 text-muted-foreground hover:text-foreground"
                  >
                    {isCollapsed ? (
                      <ChevronRight className="size-3.5 rtl:-scale-x-100" />
                    ) : (
                      <ChevronDown className="size-3.5" />
                    )}
                  </Button>
                  <FileDiff className="size-3.5 shrink-0" />
                  <span className="min-w-0 truncate font-mono">{file.filename}</span>
                  <Badge variant="outline">{prFileStatusLabel(t, file.status)}</Badge>
                  <span className="ms-auto flex shrink-0 items-center gap-2">
                    <span>
                      <span className="text-success">+{file.additions}</span>{' '}
                      <span className="text-destructive">−{file.deletions}</span>
                    </span>
                    <label className="inline-flex items-center gap-1">
                      <input
                        type="checkbox"
                        checked={isViewed}
                        disabled={setViewed.isPending}
                        aria-label={t('repository.prFiles.markViewed', { filename: file.filename })}
                        onChange={(event) => toggleViewed(file, event.target.checked)}
                      />
                      {t('repository.prFiles.viewed')}
                    </label>
                  </span>
                </div>
                {isCollapsed ? null : file.patch ? (
                  <div className="max-h-[36rem] overflow-auto py-1">
                    {hunks.map((hunk) =>
                      mode === 'split' ? (
                        <SplitHunk
                          key={`${file.filename}:${hunk.header}`}
                          hunk={hunk}
                          ignoreWhitespace={ignoreWhitespace}
                        />
                      ) : (
                        <UnifiedHunk
                          key={`${file.filename}:${hunk.header}`}
                          lines={ignoreWhitespace ? filterWhitespaceOnly(hunk) : hunk.lines}
                        />
                      ),
                    )}
                  </div>
                ) : (
                  <p className="px-3 py-2 text-xs text-muted-foreground">
                    {t('repository.prFiles.patchTooLarge')}
                  </p>
                )}
                {isCollapsed ? null : renderFileFooter?.(file)}
              </div>
            );
          })}
          {visible.length > 0 && progress.viewed === progress.total ? (
            <p className="text-xs text-muted-foreground">
              {t('repository.prFiles.allViewed')}{' '}
              <Button size="sm" variant="outline" className="h-6" onClick={() => setCollapsed({})}>
                {t('repository.prFiles.expandAll')}
              </Button>
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
