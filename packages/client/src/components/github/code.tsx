import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Copy, Download, FilePen, History, Link2, Pencil, Trash2 } from 'lucide-react';
import { lazy, Suspense, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { PanelError } from '@/components/panel-error';
import { RequiredMark } from '@/components/required-mark';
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
import { extractSymbols } from '@/lib/extract-symbols';
import { filePermalink } from '@/lib/file-permalink';
import { filePreviewKind } from '@/lib/file-preview-kind';
import { findHighlightLine } from '@/lib/find-highlight-line';
import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';
import type { GitHubRoute } from '@/lib/github-route';
import { monacoLanguageForPath } from '@/lib/monaco-language-for-path';
import { parseDelimited } from '@/lib/parse-delimited';
import { parseGeoJson } from '@/lib/parse-geo-json';
import { parseNotebook } from '@/lib/parse-notebook';
import { parseStl } from '@/lib/parse-stl';
import { rawFileUrl } from '@/lib/raw-file-url';
import {
  GITHUB_GEOJSON_PREVIEW_STROKE_WIDTH,
  GITHUB_STL_PREVIEW_STROKE_WIDTH,
} from '@/lib/svg-preview-stroke-widths';
import { useTRPC } from '@/lib/trpc';
import { formatBytes } from './format-bytes';
import { MarkdownBody } from './markdown-body';
import { relativeTime } from './relative-time';
import { splitRepo } from './split-repo';
import { UserChip } from './user-chip';

const GitHubCodeEditor = lazy(() =>
  import('./code-editor').then((module) => ({ default: module.GitHubCodeEditor })),
);

type Translate = ReturnType<typeof useTranslation>['t'];

async function copyText(t: Translate, text: string, label: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.add({ title: t('repository.code.copied', { label }) });
  } catch {
    toast.add({ title: t('repository.code.copyFailed', { label }) });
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
  const { t } = useTranslation();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const githubAuth = useQuery(trpc.githubAuth.me.queryOptions());
  const hostname = githubAuth.data?.hostname;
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
            {data.truncated ? t('repository.code.truncated') : ''}
          </span>
        ) : null}
        <span className="ms-auto flex flex-wrap items-center gap-1">
          {(['preview', 'code', 'raw', 'blame', 'history'] as FileMode[]).map((value) => (
            <Button
              key={value}
              size="sm"
              variant={mode === value ? 'secondary' : 'ghost'}
              className="h-7 px-2 text-xs"
              aria-pressed={mode === value}
              onClick={() => setMode(value)}
            >
              {t(`repository.code.mode${value.charAt(0).toUpperCase()}${value.slice(1)}`)}
            </Button>
          ))}
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs"
            onClick={() => void copyText(t, text, t('repository.code.rawFile'))}
            disabled={!data || data.binary}
          >
            <Copy className="size-3.5" /> {t('repository.code.copyRaw')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs"
            onClick={() =>
              void copyText(
                t,
                filePermalink(fullName, ref, path, undefined, undefined, hostname),
                t('repository.code.permalink'),
              )
            }
          >
            <Link2 className="size-3.5" /> {t('repository.code.permalink')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs"
            onClick={() =>
              void copyText(
                t,
                rawFileUrl(fullName, ref, path, hostname),
                t('repository.code.rawUrl'),
              )
            }
          >
            {t('repository.code.rawUrl')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs"
            disabled={!data || data.binary}
            onClick={() => setDialog('edit')}
          >
            <Pencil className="size-3.5" /> {t('repository.code.edit')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs"
            disabled={!data}
            onClick={() => setDialog('rename')}
          >
            <FilePen className="size-3.5" /> {t('repository.code.rename')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs"
            disabled={!data}
            onClick={() => setDialog('delete')}
          >
            <Trash2 className="size-3.5" /> {t('repository.code.delete')}
          </Button>
        </span>
      </div>

      {symbols.length && (mode === 'code' || kind === 'code') ? (
        <div className="flex min-w-0 flex-wrap items-center gap-1 px-3 pt-2 text-xs">
          <span className="text-muted-foreground">{t('repository.code.symbols')}</span>
          {symbols.slice(0, 40).map((symbol) => (
            <Button
              key={`${symbol.name}-${symbol.line}`}
              size="sm"
              variant={targetLine === symbol.line ? 'secondary' : 'ghost'}
              className="h-6 px-1.5 font-mono text-caption"
              aria-label={t('repository.code.symbolAria', {
                kind: symbol.kind,
                name: symbol.name,
                line: symbol.line,
              })}
              onClick={() => {
                setMode('code');
                setSymbolLine(symbol.line);
              }}
            >
              {symbol.name}
            </Button>
          ))}
          {symbols.length > 40 ? (
            <span className="text-muted-foreground">
              {t('repository.code.moreSymbols', { count: symbols.length - 40 })}
            </span>
          ) : null}
        </div>
      ) : null}
      {targetLine && mode !== 'blame' && mode !== 'history' ? (
        <p className="px-3 pt-1 text-caption text-muted-foreground">
          {t('repository.code.line', { line: targetLine })}
        </p>
      ) : null}

      <div className="min-h-0 min-w-0 flex-1 px-3 py-3">
        {file.isPending ? (
          <Skeleton className="h-32 w-full" />
        ) : file.isError ? (
          <PanelError title={t('repository.code.couldNotLoadFile')} error={file.error} />
        ) : !data ? (
          <p className="text-sm text-muted-foreground">{t('repository.code.directoryPath')}</p>
        ) : mode === 'blame' ? (
          <ScrollArea className="h-full">
            {blame.isPending ? (
              <Skeleton className="h-24 w-full" />
            ) : blame.isError ? (
              <PanelError title={t('repository.code.couldNotLoadBlame')} error={blame.error} />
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
              <PanelError title={t('repository.code.couldNotLoadHistory')} error={history.error} />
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
            <pre className="whitespace-pre-wrap break-all font-mono text-xs leading-prose">
              {data.binary ? t('repository.code.binaryNoRaw') : text}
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
            <PanelError title={t('repository.code.couldNotLoadStl')} error={stlBytes.error} />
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
                    className="overflow-auto rounded-md border border-border bg-muted/30 px-3 py-2 font-mono text-xs leading-prose"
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
  const { t } = useTranslation();
  const preview = useMemo(() => parseGeoJson(text), [text]);
  if (!preview)
    return <p className="text-sm text-muted-foreground">{t('repository.code.notValidGeoJson')}</p>;
  return (
    <ScrollArea className="h-full">
      <div className="grid gap-2">
        <svg
          viewBox="0 0 100 62.5"
          className="w-full rounded-md border border-border bg-muted/20"
          role="img"
          aria-label={t('repository.code.geoJsonAria', { count: preview.featureCount })}
        >
          {preview.paths.map((pathData) => (
            <path
              key={pathData}
              d={pathData}
              fill="none"
              stroke="currentColor"
              strokeWidth={GITHUB_GEOJSON_PREVIEW_STROKE_WIDTH}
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
          {t('repository.code.geoJsonSummary', {
            count: preview.featureCount,
            types: preview.geometryTypes.join(', ') || t('repository.code.noGeometry'),
          })}
          {preview.bounds
            ? ` · ${t('repository.code.boundsRange', {
                min: `${preview.bounds.minLon.toFixed(3)}, ${preview.bounds.minLat.toFixed(3)}`,
                max: `${preview.bounds.maxLon.toFixed(3)}, ${preview.bounds.maxLat.toFixed(3)}`,
              })}`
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
  const { t } = useTranslation();
  const preview = useMemo(() => {
    const binary = atob(contentBase64);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return parseStl(bytes);
  }, [contentBase64]);
  if (!preview)
    return <p className="text-sm text-muted-foreground">{t('repository.code.notReadableStl')}</p>;
  return (
    <ScrollArea className="h-full">
      <div className="grid gap-2">
        <svg
          viewBox="0 0 100 75"
          className="w-full rounded-md border border-border bg-muted/20"
          role="img"
          aria-label={t('repository.code.stlAria', { count: preview.triangleCount })}
        >
          {preview.polygons.map((polygon) => (
            <polygon
              key={polygon.points}
              points={polygon.points}
              className="fill-primary stroke-background"
              strokeWidth={GITHUB_STL_PREVIEW_STROKE_WIDTH}
              fillOpacity={polygon.shade}
            />
          ))}
        </svg>
        <p className="text-xs text-muted-foreground">
          {t('repository.code.stlSummary', {
            format: preview.format,
            count: preview.triangleCount,
            min: preview.bounds.min.map((value) => value.toFixed(1)).join(', '),
            max: preview.bounds.max.map((value) => value.toFixed(1)).join(', '),
          })}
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
  const { t } = useTranslation();
  return (
    <div className="grid gap-2 text-sm text-muted-foreground">
      <p>{t('repository.code.binaryFile', { size: formatBytes(size) })}</p>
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
              .catch(() => toast.add({ title: t('repository.code.downloadFailed') }));
          }}
        >
          <Download className="size-3.5" /> {t('repository.code.download')}
        </Button>
      ) : null}
    </div>
  );
}

function CsvPreview({ text, delimiter }: { text: string; delimiter: ',' | '\t' }) {
  const { t } = useTranslation();
  const rows = parseDelimited(text, delimiter);
  if (!rows.length)
    return <p className="text-sm text-muted-foreground">{t('repository.code.emptyTable')}</p>;
  const [head, ...body] = rows;
  if (!head)
    return <p className="text-sm text-muted-foreground">{t('repository.code.emptyTable')}</p>;
  return (
    <ScrollArea className="h-full">
      <table className="w-full border-collapse text-xs">
        <thead>
          <tr>
            {head.map((cell) => (
              <th
                key={`h-${cell}`}
                className="border border-border bg-muted/50 px-2 py-1 text-start font-semibold"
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
        <p className="pt-2 text-xs text-muted-foreground">{t('repository.code.firstRows')}</p>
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
  const { t } = useTranslation();
  const trpc = useTRPC();
  const { owner, repo } = splitRepo(fullName);
  const [content, setContent] = useState(initialContent);
  const [newPath, setNewPath] = useState(path);
  const [message, setMessage] = useState(() =>
    kind === 'edit'
      ? t('repository.code.updateMessage', { path })
      : kind === 'rename'
        ? t('repository.code.renameMessage', { path })
        : t('repository.code.deleteMessage', { path }),
  );
  const fail = (error: { message: string }) =>
    toast.add({ title: t('repository.code.writeFailed'), description: error.message });
  const write = useMutation(
    trpc.integrations.githubWriteFile.mutationOptions({
      onSuccess: () => {
        toast.add({ title: t('repository.code.committed') });
        onDone(path);
      },
      onError: fail,
    }),
  );
  const rename = useMutation(
    trpc.integrations.githubRenameFile.mutationOptions({
      onSuccess: (data) => {
        toast.add({ title: t('repository.code.renamed') });
        onDone(data.path);
      },
      onError: fail,
    }),
  );
  const remove = useMutation(
    trpc.integrations.githubDeleteFile.mutationOptions({
      onSuccess: () => {
        toast.add({ title: t('repository.code.deleted') });
        onDone();
      },
      onError: fail,
    }),
  );
  const pending = write.isPending || rename.isPending || remove.isPending;
  const [submitted, setSubmitted] = useState(false);
  const validate = () =>
    collectFormErrors([
      ...(kind === 'rename'
        ? [
            {
              fieldId: 'github-code-new-path',
              label: t('repository.code.newPath'),
              message: !newPath.trim()
                ? t('formFieldRequired')
                : newPath.trim() === path
                  ? t('repository.code.newPathDifferent')
                  : null,
            },
          ]
        : []),
      {
        fieldId: 'github-code-message',
        label: t('repository.code.commitMessage'),
        message: message.trim() ? null : t('formFieldRequired'),
      },
    ]);
  const formErrors = submitted ? validate() : [];
  const newPathError = formErrors.find((e) => e.fieldId === 'github-code-new-path');
  const messageError = formErrors.find((e) => e.fieldId === 'github-code-message');
  const submitCommit = () => {
    setSubmitted(true);
    const first = validate()[0];
    if (first) {
      focusFormField(first.fieldId);
      return;
    }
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
  };
  const enterSubmit = (event: React.KeyboardEvent) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      submitCommit();
    }
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={kind === 'edit' ? 'max-w-3xl' : 'max-w-lg'}>
        <DialogHeader>
          <DialogTitle>
            {kind === 'edit'
              ? t('repository.code.editTitle', { path })
              : kind === 'rename'
                ? t('repository.code.renameTitle', { path })
                : t('repository.code.deleteTitle', { path })}
          </DialogTitle>
        </DialogHeader>
        <div className="grid gap-2">
          <FormErrorSummary errors={formErrors} />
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
            <span className="grid gap-1">
              <label htmlFor="github-code-new-path" className="text-xs text-muted-foreground">
                {t('repository.code.newPath')}
                <RequiredMark />
              </label>
              <Input
                id="github-code-new-path"
                value={newPath}
                onChange={(event) => setNewPath(event.target.value)}
                onKeyDown={enterSubmit}
                aria-required="true"
                aria-invalid={!!newPathError}
                aria-describedby={newPathError ? 'github-code-new-path-error' : undefined}
              />
              {newPathError ? (
                <span id="github-code-new-path-error" className="text-xs text-destructive">
                  {newPathError.message}
                </span>
              ) : null}
            </span>
          ) : null}
          {kind === 'delete' ? (
            <p className="text-sm text-muted-foreground">
              {branch
                ? t('repository.code.deleteDescriptionBranch', { path, branch })
                : t('repository.code.deleteDescription', { path })}
            </p>
          ) : null}
          <span className="grid gap-1">
            <label htmlFor="github-code-message" className="text-xs text-muted-foreground">
              {t('repository.code.commitMessage')}
              <RequiredMark />
            </label>
            <Input
              id="github-code-message"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              onKeyDown={enterSubmit}
              placeholder={t('repository.code.commitMessage')}
              aria-required="true"
              aria-invalid={!!messageError}
              aria-describedby={messageError ? 'github-code-message-error' : undefined}
            />
            {messageError ? (
              <span id="github-code-message-error" className="text-xs text-destructive">
                {messageError.message}
              </span>
            ) : null}
          </span>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('repository.code.cancel')}
          </Button>
          <Button disabled={pending} onClick={submitCommit}>
            {pending
              ? t('repository.code.committing')
              : kind === 'delete'
                ? t('repository.code.deleteFile')
                : t('repository.code.commit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
