import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Copy, Download, FilePen, History, Link2, Pencil, Trash2 } from 'lucide-react';
import { lazy, Suspense, useMemo, useState } from 'react';
import { PanelError } from '@/components/PanelStates';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import {
  filePermalink,
  filePreviewKind,
  monacoLanguageForPath,
  parseDelimited,
  parseNotebook,
  rawFileUrl,
} from '@/lib/github-code';
import { extractSymbols, findHighlightLine, parseGeoJson, parseStl } from '@/lib/github-repo-home';
import type { GitHubRoute } from '@/lib/github-route';
import { useTRPC } from '@/lib/trpc';
import { formatBytes, MarkdownBody, relativeTime, splitRepo, UserChip } from './shared';

const GitHubCodeEditor = lazy(() =>
  import('./code-editor').then((module) => ({ default: module.GitHubCodeEditor })),
);

async function copyText(text: string, label: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.add({ title: `${label} copied` });
  } catch {
    toast.add({ title: `Could not copy ${label.toLowerCase()}` });
  }
}

type FileMode = 'preview' | 'code' | 'raw' | 'blame' | 'history';

/** File view: Monaco highlighting, previews, blame, history, edit. */
export function FileDetail({
  fullName,
  path,
  refName,
  line,
  highlight,
  navigate,
}: {
  fullName: string;
  path: string;
  line?: number | undefined;
  highlight?: string | undefined;
  refName?: string | undefined;
  navigate: (route: GitHubRoute) => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { owner, repo } = splitRepo(fullName);
  const [mode, setMode] = useState<FileMode>('preview');
  const [symbolLine, setSymbolLine] = useState<number | null>(null);
  const [dialog, setDialog] = useState<'edit' | 'rename' | 'delete' | null>(null);
  const file = useQuery(
    trpc.integrations.githubRepoContents.queryOptions({ owner, repo, path, ref: refName }),
  );
  const blame = useQuery({
    ...trpc.integrations.githubFileBlame.queryOptions({ owner, repo, path, ref: refName }),
    enabled: mode === 'blame',
  });
  const history = useQuery({
    ...trpc.integrations.githubCommits.queryOptions({ owner, repo, path, ref: refName }),
    enabled: mode === 'history',
  });
  const stlBytes = useQuery({
    ...trpc.integrations.githubFilePreviewBytes.queryOptions({
      owner,
      repo,
      path,
      ref: refName,
    }),
    enabled: filePreviewKind(path) === 'stl',
  });
  const invalidate = () => void queryClient.invalidateQueries(trpc.integrations.pathFilter());
  const data = file.data?.kind === 'file' ? file.data : null;
  const kind = filePreviewKind(path);
  const text = data?.text ?? '';
  const ref = refName ?? 'HEAD';
  const symbols = useMemo(
    () => (data && !data.binary && kind === 'code' ? extractSymbols(text) : []),
    [data, kind, text],
  );
  const targetLine =
    symbolLine ?? line ?? (highlight && text ? findHighlightLine(text, highlight) : null);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex min-w-0 flex-wrap items-center gap-2 px-3 pt-3 text-xs">
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-1.5"
          onClick={() => navigate({ kind: 'repo', repo: fullName, tab: 'files' })}
        >
          <ArrowLeft className="size-3.5" /> {fullName}
        </Button>
        <span className="min-w-0 truncate font-mono">{path}</span>
        {refName ? <Badge variant="outline">{refName}</Badge> : null}
        {data ? (
          <span className="text-muted-foreground">
            {formatBytes(data.size)}
            {data.truncated ? ' · truncated at 512 KiB' : ''}
          </span>
        ) : null}
        <span className="ml-auto flex flex-wrap items-center gap-1">
          {(['preview', 'code', 'raw', 'blame', 'history'] as FileMode[]).map((value) => (
            <Button
              key={value}
              size="sm"
              variant={mode === value ? 'secondary' : 'ghost'}
              className="h-7 px-2 text-xs capitalize"
              aria-pressed={mode === value}
              onClick={() => setMode(value)}
            >
              {value}
            </Button>
          ))}
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs"
            onClick={() => void copyText(text, 'Raw file')}
            disabled={!data || data.binary}
          >
            <Copy className="size-3.5" /> Copy raw
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs"
            onClick={() => void copyText(filePermalink(fullName, ref, path), 'Permalink')}
          >
            <Link2 className="size-3.5" /> Permalink
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs"
            onClick={() => void copyText(rawFileUrl(fullName, ref, path), 'Raw URL')}
          >
            Raw URL
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs"
            disabled={!data || data.binary}
            onClick={() => setDialog('edit')}
          >
            <Pencil className="size-3.5" /> Edit
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs"
            disabled={!data}
            onClick={() => setDialog('rename')}
          >
            <FilePen className="size-3.5" /> Rename
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs"
            disabled={!data}
            onClick={() => setDialog('delete')}
          >
            <Trash2 className="size-3.5" /> Delete
          </Button>
        </span>
      </div>

      {symbols.length && (mode === 'code' || kind === 'code') ? (
        <div className="flex min-w-0 flex-wrap items-center gap-1 px-3 pt-2 text-xs">
          <span className="text-muted-foreground">Symbols</span>
          {symbols.slice(0, 40).map((symbol) => (
            <Button
              key={`${symbol.name}-${symbol.line}`}
              size="sm"
              variant={targetLine === symbol.line ? 'secondary' : 'ghost'}
              className="h-6 px-1.5 font-mono text-[11px]"
              aria-label={`${symbol.kind} ${symbol.name}, line ${symbol.line}`}
              onClick={() => {
                setMode('code');
                setSymbolLine(symbol.line);
              }}
            >
              {symbol.name}
            </Button>
          ))}
          {symbols.length > 40 ? (
            <span className="text-muted-foreground">+{symbols.length - 40} more</span>
          ) : null}
        </div>
      ) : null}
      {targetLine && mode !== 'blame' && mode !== 'history' ? (
        <p className="px-3 pt-1 text-[11px] text-muted-foreground">Line {targetLine}</p>
      ) : null}

      <div className="min-h-0 min-w-0 flex-1 px-3 py-3">
        {file.isPending ? (
          <Skeleton className="h-32 w-full" />
        ) : file.isError ? (
          <PanelError title="Could not load file" error={file.error} />
        ) : !data ? (
          <p className="text-sm text-muted-foreground">This path is a directory.</p>
        ) : mode === 'blame' ? (
          <ScrollArea className="h-full">
            {blame.isPending ? (
              <Skeleton className="h-24 w-full" />
            ) : blame.isError ? (
              <PanelError title="Could not load blame" error={blame.error} />
            ) : (
              <div className="grid gap-0.5">
                {blame.data.ranges.map((range) => (
                  <div
                    key={`${range.sha}-${range.startingLine}`}
                    className="flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-xs hover:bg-accent"
                  >
                    <code className="shrink-0 font-mono text-muted-foreground">
                      {range.startingLine}–{range.endingLine}
                    </code>
                    <UserChip user={range.author} />
                    {range.authorName && !range.author ? <span>{range.authorName}</span> : null}
                    <span className="min-w-0 flex-1 truncate">{range.message}</span>
                    <code className="shrink-0 font-mono text-muted-foreground">
                      {range.sha.slice(0, 7)}
                    </code>
                    <span className="shrink-0 text-muted-foreground">
                      {relativeTime(range.date)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </ScrollArea>
        ) : mode === 'history' ? (
          <ScrollArea className="h-full">
            {history.isPending ? (
              <Skeleton className="h-24 w-full" />
            ) : history.isError ? (
              <PanelError title="Could not load history" error={history.error} />
            ) : (
              <div className="grid gap-0.5">
                {history.data.items.map((commit) => (
                  <div
                    key={commit.sha}
                    className="flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-xs hover:bg-accent"
                  >
                    <History className="size-3.5 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate">{commit.message.split('\n')[0]}</span>
                    <UserChip user={commit.author} />
                    <code className="shrink-0 font-mono text-muted-foreground">
                      {commit.sha.slice(0, 7)}
                    </code>
                    <span className="shrink-0 text-muted-foreground">
                      {relativeTime(commit.date)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </ScrollArea>
        ) : mode === 'raw' ? (
          <ScrollArea className="h-full">
            <pre className="whitespace-pre-wrap break-all font-mono text-xs leading-relaxed">
              {data.binary ? 'Binary file — no raw text preview.' : text}
            </pre>
          </ScrollArea>
        ) : mode === 'code' || kind === 'code' ? (
          data.binary ? (
            <BinaryNotice size={data.size} downloadUrl={data.downloadUrl} name={data.name} />
          ) : (
            <div className="h-full overflow-hidden rounded-md border border-border">
              <Suspense fallback={<Skeleton className="h-full w-full" />}>
                <GitHubCodeEditor
                  key={targetLine ?? 'top'}
                  value={text}
                  language={monacoLanguageForPath(path)}
                  revealLine={targetLine}
                />
              </Suspense>
            </div>
          )
        ) : kind === 'markdown' ? (
          <ScrollArea className="h-full">
            <MarkdownBody text={text} />
          </ScrollArea>
        ) : kind === 'image' ? (
          <ScrollArea className="h-full">
            {data.downloadUrl ? (
              <img
                src={data.downloadUrl}
                alt={data.name}
                className="max-h-[70vh] max-w-full rounded-md border border-border object-contain"
              />
            ) : (
              <BinaryNotice size={data.size} downloadUrl={data.downloadUrl} name={data.name} />
            )}
          </ScrollArea>
        ) : kind === 'pdf' ? (
          data.downloadUrl ? (
            <iframe
              src={data.downloadUrl}
              title={data.name}
              className="h-full w-full rounded-md border border-border"
            />
          ) : (
            <BinaryNotice size={data.size} downloadUrl={data.downloadUrl} name={data.name} />
          )
        ) : kind === 'geojson' ? (
          <GeoJsonPreviewView text={text} />
        ) : kind === 'stl' ? (
          stlBytes.isPending ? (
            <Skeleton className="h-32 w-full" />
          ) : stlBytes.isError ? (
            <PanelError title="Could not load STL preview" error={stlBytes.error} />
          ) : (
            <StlPreviewView contentBase64={stlBytes.data.contentBase64} />
          )
        ) : kind === 'csv' ? (
          <CsvPreview text={text} delimiter={path.toLowerCase().endsWith('.tsv') ? '\t' : ','} />
        ) : kind === 'notebook' ? (
          <ScrollArea className="h-full">
            <div className="grid gap-3">
              {parseNotebook(text).map((cell) =>
                cell.type === 'markdown' ? (
                  <MarkdownBody key={`md-${cell.source}`} text={cell.source} />
                ) : (
                  <pre
                    key={`code-${cell.source}`}
                    className="overflow-auto rounded-md border border-border bg-muted/30 px-3 py-2 font-mono text-xs leading-relaxed"
                  >
                    {cell.source}
                  </pre>
                ),
              )}
            </div>
          </ScrollArea>
        ) : (
          <BinaryNotice size={data.size} downloadUrl={data.downloadUrl} name={data.name} />
        )}
      </div>

      {dialog && data ? (
        <FileActionDialog
          kind={dialog}
          fullName={fullName}
          path={path}
          branch={refName}
          sha={data.sha}
          initialContent={text}
          onClose={() => setDialog(null)}
          onDone={(nextPath) => {
            setDialog(null);
            invalidate();
            if (dialog === 'delete') navigate({ kind: 'repo', repo: fullName, tab: 'files' });
            else if (nextPath && nextPath !== path)
              navigate({ kind: 'file', repo: fullName, path: nextPath, ref: refName });
          }}
        />
      ) : null}
    </div>
  );
}

function GeoJsonPreviewView({ text }: { text: string }) {
  const preview = useMemo(() => parseGeoJson(text), [text]);
  if (!preview) return <p className="text-sm text-muted-foreground">Not valid GeoJSON.</p>;
  return (
    <ScrollArea className="h-full">
      <div className="grid gap-2">
        <svg
          viewBox="0 0 100 62.5"
          className="w-full rounded-md border border-border bg-muted/20"
          role="img"
          aria-label={`GeoJSON map, ${preview.featureCount} features`}
        >
          {preview.paths.map((pathData) => (
            <path
              key={pathData}
              d={pathData}
              fill="none"
              stroke="currentColor"
              strokeWidth={0.4}
              className="text-primary"
            />
          ))}
          {preview.points.map((point) => (
            <circle
              key={`${point.x}-${point.y}`}
              cx={point.x}
              cy={point.y}
              r={0.9}
              className="fill-primary"
            />
          ))}
        </svg>
        <p className="text-xs text-muted-foreground">
          {preview.featureCount} feature{preview.featureCount === 1 ? '' : 's'} ·{' '}
          {preview.geometryTypes.join(', ') || 'no geometry'}
          {preview.bounds
            ? ` · ${preview.bounds.minLon.toFixed(3)}, ${preview.bounds.minLat.toFixed(3)} to ${preview.bounds.maxLon.toFixed(3)}, ${preview.bounds.maxLat.toFixed(3)}`
            : ''}
        </p>
        {preview.sampleProperties ? (
          <dl className="grid gap-0.5 text-xs">
            {Object.entries(preview.sampleProperties).map(([key, value]) => (
              <div key={key} className="flex gap-2">
                <dt className="font-medium">{key}</dt>
                <dd className="min-w-0 truncate text-muted-foreground">{value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>
    </ScrollArea>
  );
}

function StlPreviewView({ contentBase64 }: { contentBase64: string }) {
  const preview = useMemo(() => {
    const binary = atob(contentBase64);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return parseStl(bytes);
  }, [contentBase64]);
  if (!preview) return <p className="text-sm text-muted-foreground">Not a readable STL model.</p>;
  return (
    <ScrollArea className="h-full">
      <div className="grid gap-2">
        <svg
          viewBox="0 0 100 75"
          className="w-full rounded-md border border-border bg-muted/20"
          role="img"
          aria-label={`STL model, ${preview.triangleCount} triangles`}
        >
          {preview.polygons.map((polygon) => (
            <polygon
              key={polygon.points}
              points={polygon.points}
              className="fill-primary stroke-background"
              strokeWidth={0.08}
              fillOpacity={polygon.shade}
            />
          ))}
        </svg>
        <p className="text-xs text-muted-foreground">
          {preview.format} STL · {preview.triangleCount} triangles · bounds{' '}
          {preview.bounds.min.map((value) => value.toFixed(1)).join(', ')} to{' '}
          {preview.bounds.max.map((value) => value.toFixed(1)).join(', ')}
        </p>
      </div>
    </ScrollArea>
  );
}

function BinaryNotice({
  size,
  downloadUrl,
  name,
}: {
  size: number;
  downloadUrl: string | null;
  name: string;
}) {
  return (
    <div className="grid gap-2 text-sm text-muted-foreground">
      <p>Binary file ({formatBytes(size)}).</p>
      {downloadUrl ? (
        <Button
          size="sm"
          variant="outline"
          className="w-fit"
          onClick={() => {
            void fetch(downloadUrl)
              .then((response) => response.blob())
              .then((blob) => {
                const url = URL.createObjectURL(blob);
                const anchor = document.createElement('a');
                anchor.href = url;
                anchor.download = name;
                anchor.click();
                URL.revokeObjectURL(url);
              })
              .catch(() => toast.add({ title: 'Download failed' }));
          }}
        >
          <Download className="size-3.5" /> Download
        </Button>
      ) : null}
    </div>
  );
}

function CsvPreview({ text, delimiter }: { text: string; delimiter: ',' | '\t' }) {
  const rows = parseDelimited(text, delimiter);
  if (!rows.length) return <p className="text-sm text-muted-foreground">Empty table.</p>;
  const [head, ...body] = rows;
  return (
    <ScrollArea className="h-full">
      <table className="w-full border-collapse text-xs">
        <thead>
          <tr>
            {head.map((cell) => (
              <th
                key={`h-${cell}`}
                className="border border-border bg-muted/50 px-2 py-1 text-left font-semibold"
              >
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {body.map((row) => (
            <tr key={`r-${row.join('|')}`}>
              {row.map((cell) => (
                <td key={`c-${cell}`} className="border border-border px-2 py-1">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length >= 200 ? (
        <p className="pt-2 text-xs text-muted-foreground">Showing the first 200 rows.</p>
      ) : null}
    </ScrollArea>
  );
}

function FileActionDialog({
  kind,
  fullName,
  path,
  branch,
  sha,
  initialContent,
  onClose,
  onDone,
}: {
  kind: 'edit' | 'rename' | 'delete';
  fullName: string;
  path: string;
  branch?: string | undefined;
  sha: string;
  initialContent: string;
  onClose: () => void;
  onDone: (nextPath?: string | undefined) => void;
}) {
  const trpc = useTRPC();
  const { owner, repo } = splitRepo(fullName);
  const [content, setContent] = useState(initialContent);
  const [newPath, setNewPath] = useState(path);
  const [message, setMessage] = useState(
    kind === 'edit' ? `Update ${path}` : kind === 'rename' ? `Rename ${path}` : `Delete ${path}`,
  );
  const fail = (error: { message: string }) =>
    toast.add({ title: 'GitHub write failed', description: error.message });
  const write = useMutation(
    trpc.integrations.githubWriteFile.mutationOptions({
      onSuccess: () => {
        toast.add({ title: 'Committed' });
        onDone(path);
      },
      onError: fail,
    }),
  );
  const rename = useMutation(
    trpc.integrations.githubRenameFile.mutationOptions({
      onSuccess: (data) => {
        toast.add({ title: 'Renamed' });
        onDone(data.path);
      },
      onError: fail,
    }),
  );
  const remove = useMutation(
    trpc.integrations.githubDeleteFile.mutationOptions({
      onSuccess: () => {
        toast.add({ title: 'Deleted' });
        onDone();
      },
      onError: fail,
    }),
  );
  const pending = write.isPending || rename.isPending || remove.isPending;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={kind === 'edit' ? 'max-w-3xl' : 'max-w-lg'}>
        <DialogHeader>
          <DialogTitle>
            {kind === 'edit'
              ? `Edit ${path}`
              : kind === 'rename'
                ? `Rename ${path}`
                : `Delete ${path}?`}
          </DialogTitle>
        </DialogHeader>
        <div className="grid gap-2">
          {kind === 'edit' ? (
            <div className="h-80 overflow-hidden rounded-md border border-border">
              <Suspense fallback={<Skeleton className="h-full w-full" />}>
                <GitHubCodeEditor
                  value={content}
                  language={monacoLanguageForPath(path)}
                  readOnly={false}
                  onChange={setContent}
                />
              </Suspense>
            </div>
          ) : null}
          {kind === 'rename' ? (
            <Input
              value={newPath}
              onChange={(event) => setNewPath(event.target.value)}
              aria-label="New path"
            />
          ) : null}
          {kind === 'delete' ? (
            <p className="text-sm text-muted-foreground">
              This commits a deletion of <code className="font-mono">{path}</code>
              {branch ? ` on ${branch}` : ''}. The file stays in git history.
            </p>
          ) : null}
          <Input
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder="Commit message"
            aria-label="Commit message"
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={
              pending ||
              !message.trim() ||
              (kind === 'rename' && (!newPath.trim() || newPath.trim() === path))
            }
            onClick={() => {
              if (kind === 'edit')
                write.mutate({ owner, repo, path, content, message: message.trim(), branch, sha });
              else if (kind === 'rename')
                rename.mutate({
                  owner,
                  repo,
                  path,
                  newPath: newPath.trim(),
                  message: message.trim(),
                  branch,
                });
              else remove.mutate({ owner, repo, path, message: message.trim(), branch, sha });
            }}
          >
            {pending ? 'Committing…' : kind === 'delete' ? 'Delete file' : 'Commit'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
