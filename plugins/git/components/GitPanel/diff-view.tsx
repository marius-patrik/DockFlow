<<<<<<<< HEAD:plugins/git/components/GitPanel/diff-view.tsx
import 'react-diff-view/style/index.css';
========
/** Part 3 of 3 — split from ../GitPanel.tsx; entry re-exports all parts. */

import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
>>>>>>>> origin/agent/strangler-database:plugins/git/components/GitPanel/part-03.tsx
import { DiffEditor } from '@monaco-editor/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { Diff, Hunk, markEdits, parseDiff, tokenize } from 'react-diff-view';
<<<<<<<< HEAD:plugins/git/components/GitPanel/diff-view.tsx
import { PanelEmpty } from '@/components/panel-empty';
import { PanelError } from '@/components/panel-error';
import { PanelLoading } from '@/components/panel-loading';
import { HunkReview } from '@/components/source-control/HunkReview';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { useTRPC } from '@/lib/trpc';
import { useMonacoOptions } from '@/lib/use-monaco-options';
import { useMonacoTheme } from '@/lib/use-monaco-theme';
import { useSetting } from '@/lib/use-setting';
import { languageFor, type SelectedDiff } from './part-01';
========
import 'react-diff-view/style/index.css';
import { PanelError, PanelLoading } from '@dockflow/lib/components/PanelStates';
import { Tip } from '@dockflow/lib/components/Tip';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { ScrollArea } from '@dockflow/lib/components/ui/scroll-area';
import { useSetting } from '@dockflow/lib/settings';
import { getGitHost } from '../git-host/get-git-host';
import { HunkReview } from '../source-control/HunkReview';
import type { SelectedDiff } from './part-01';
import { languageFor } from './part-01';

/**
 * Selected-file badge over the diff: filename first, the muted
 * directory truncates first (flex-1/min-w-0), full path in the tooltip.
 */
export function SelectedFileBadge({ selected }: { selected: SelectedDiff }) {
  const name = selected.path.split('/').pop() ?? selected.path;
  const dir = selected.path.slice(0, selected.path.length - name.length).replace(/\/$/, '');
  const state = selected.untracked ? 'untracked' : selected.staged ? 'staged' : 'working tree';
  return (
    <Tip content={<span className="font-mono text-caption break-all">{selected.path}</span>}>
      <Badge variant="outline" className="max-w-[min(36rem,60vw)] min-w-0 shrink bg-background/80">
        <span className="min-w-0 shrink truncate">{name}</span>
        {dir ? <span className="min-w-0 flex-1 truncate text-muted-foreground">{dir}</span> : null}
        <span className="shrink-0">· {state}</span>
      </Badge>
    </Tip>
  );
}
>>>>>>>> origin/agent/strangler-database:plugins/git/components/GitPanel/part-03.tsx

export function DiffView({
  selected,
  view,
  onSwitchToSide,
}: {
  selected: SelectedDiff;
  view: 'side' | 'word';
  onSwitchToSide?: (() => void) | undefined;
}) {
  const host = getGitHost();
  const monacoTheme = host.useMonacoTheme();
  const PanelEmpty = host.panelEmpty;
  const ignoreWhitespace = useSetting<boolean>('git.diff.ignoreWhitespace') === true;
  const monacoOptions = host.useMonacoOptions({
    readOnly: true,
    renderSideBySide: true,
    ignoreTrimWhitespace: ignoreWhitespace,
  });
  const trpc = host.useGitApi();
  const isImage = /\.(png|jpe?g|gif|webp|bmp|avif|svg|ico)$/i.test(selected.path);
  const imageBefore = useQuery({
    ...trpc.git.imageAt.queryOptions({ path: selected.path, ref: 'HEAD' }),
    enabled: isImage,
  });
  const imageAfter = useQuery({
    ...trpc.git.imageAt.queryOptions({
      path: selected.path,
      ref: selected.staged ? 'index' : 'worktree',
    }),
    enabled: isImage,
  });
  const queryClient = useQueryClient();
  const diff = useQuery(
    trpc.git.diff.queryOptions({
      path: selected.path,
      staged: selected.staged,
      ignoreWhitespace,
    }),
  );
  const original = useQuery({
    ...trpc.git.show.queryOptions({ path: selected.path, ref: 'HEAD' }),
    enabled: view === 'side',
    retry: false,
  });
  const modifiedStaged = useQuery({
    ...trpc.git.show.queryOptions({ path: selected.path, ref: 'index' }),
    enabled: view === 'side' && selected.staged,
    retry: false,
  });
  const modifiedWorking = useQuery({
    ...trpc.files.read.queryOptions({ path: selected.path }),
    enabled: view === 'side' && !selected.staged,
    retry: false,
  });

  const wordDiff = useMemo(() => {
    if (!diff.data?.diff.trim()) return null;
    try {
      const [file] = parseDiff(diff.data.diff);
      if (!file || file.hunks.length === 0) return null;
      const tokens = tokenize(file.hunks, {
        highlight: false,
        enhancers: [markEdits(file.hunks, { type: 'block' })],
      });
      return { file, tokens };
    } catch (error) {
      ignoreCaughtError(
        'parse git diff preview',
        error,
        'an unparseable diff renders as no preview',
      );
      return null;
    }
  }, [diff.data]);

  if (isImage) {
    if (imageBefore.isPending || imageAfter.isPending)
      return <PanelLoading label="Loading image diff…" />;
    const pane = (label: string, dataUrl: string | null | undefined) => (
      <figure className="grid min-w-0 content-start gap-1">
        <figcaption className="text-caption font-medium tracking-wide text-muted-foreground uppercase">
          {label}
        </figcaption>
        {dataUrl ? (
          <img
            src={dataUrl}
            alt={`${label}: ${selected.path}`}
            className="max-h-[70vh] w-full rounded-md border border-border object-contain"
          />
        ) : (
          <p className="rounded-md border border-dashed border-border p-4 text-xs text-muted-foreground">
            No image on this side (added, deleted, too large, or SSH workspace).
          </p>
        )}
      </figure>
    );
    return (
      <ScrollArea className="h-full">
        <div className="grid grid-cols-2 gap-3 p-3 pb-8" data-image-diff>
          {pane('Before (HEAD)', imageBefore.data?.dataUrl)}
          {pane(
            selected.staged ? 'After (staged)' : 'After (working tree)',
            imageAfter.data?.dataUrl,
          )}
        </div>
      </ScrollArea>
    );
  }

  if (view === 'word') {
    if (diff.isPending)
      return (
        <PanelLoading
          label="Loading diff…"
          stage={`Diffing ${selected.path}…`}
          onCancel={() =>
            void queryClient.cancelQueries({
              queryKey: trpc.git.diff.queryKey({ path: selected.path, staged: selected.staged }),
            })
          }
        />
      );
    if (diff.isError) {
      return (
        <PanelError
          title="Could not load diff"
          error={diff.error}
          onRetry={() => void diff.refetch()}
        />
      );
    }
    if (!wordDiff) {
      return (
        <PanelEmpty
          kind="no-results"
          title="No textual diff"
          description={
            selected.untracked
              ? 'Untracked files have no previous version. The side-by-side view shows the full file.'
              : 'This change has no text hunks. Try the side-by-side view.'
          }
        >
          {onSwitchToSide ? (
            <Button size="sm" onClick={onSwitchToSide}>
              Open side-by-side view
            </Button>
          ) : null}
        </PanelEmpty>
      );
    }
    return (
      <ScrollArea className="h-full">
        <div className="p-2 pb-8 text-xs">
          <Diff
            viewType="split"
            diffType={wordDiff.file.type}
            hunks={wordDiff.file.hunks}
            tokens={wordDiff.tokens}
          >
            {(hunks) => hunks.map((hunk) => <Hunk key={hunk.content} hunk={hunk} />)}
          </Diff>
          <HunkReview
            path={selected.path}
            staged={selected.staged}
            ignoreWhitespace={ignoreWhitespace}
          />
        </div>
      </ScrollArea>
    );
  }

  const modified = selected.staged ? modifiedStaged : modifiedWorking;
  if (original.isPending || modified.isPending)
    return (
      <PanelLoading label="Loading diff…" stage={`Loading both versions of ${selected.path}…`} />
    );
  // An untracked file has no HEAD version by definition; every other
  // load failure is a real error, never a silently empty diff.
  const diffError = modified.error ?? (selected.untracked ? null : original.error);
  if (diffError) {
    return (
      <PanelError
        title="Could not load diff"
        error={diffError}
        onRetry={() => {
          fireAndForget('refetch original diff', original.refetch());
          fireAndForget('refetch modified diff', modified.refetch());
        }}
      />
    );
  }
  return (
    // Keyed by file: swapping original/modified props on one editor
    // races Monaco's model disposal ("TextModel got disposed before
    // DiffEditorWidget model got reset") when files switch quickly.
    <DiffEditor
      key={`${selected.path}:${selected.staged ? 'staged' : 'working'}`}
      original={original.data?.content ?? ''}
      modified={modified.data?.content ?? ''}
      language={languageFor(selected.path)}
      theme={monacoTheme}
      options={monacoOptions}
    />
  );
}
