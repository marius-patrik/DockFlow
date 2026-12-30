import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { Button } from '@dockflow/lib/components/ui/button';
import { toast } from '@dockflow/lib/components/ui/toast';
import { collectFormErrors } from '@dockflow/lib/form-errors/collect-form-errors';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileUp, GitMerge, ListMusic } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { RequiredMark } from '@/components/required-mark';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { fetchAllMusicPlaylistPages } from '@/lib/fetch-all-music-playlist-pages';
import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';
import { PLAYLIST_SORT_FIELDS, type PlaylistSortField } from '@/lib/music-playlist-tools';
import { useTRPC, useTRPCClient } from '@/lib/trpc';

/**
 * Music slice 14: playlist import/export + tools view. Import parses
 * M3U/PLS/XSPF/CSV/JSON/text/iTunes-XML files (or pasted tracklists),
 * previews the library-matching report with confidence, then creates
 * playlists from matched tracks. Export downloads
 * M3U8/CSV/JSON/XSPF/PLS; tools merge playlists, dedupe, permanently
 * sort, and show stats with a cover collage.
 */

const inputClass = 'rounded-md border bg-background px-2 py-1.5 text-sm';

function downloadText(filename: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function formatDuration(totalMs: number): string {
  const minutes = Math.round(totalMs / 60_000);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

export function MusicPlaylistIoView() {
  const { t } = useTranslation();
  const trpc = { music: getMusicHost().useMusicApi() };
  const client = { music: getMusicHost().useMusicClient() };
  const queryClient = useQueryClient();
  const playlists = useQuery({
    queryKey: trpc.music.playlists.queryKey(),
    queryFn: () =>
      fetchAllMusicPlaylistPages((cursor) =>
        client.music.playlists.query({ limit: 200, ...(cursor ? { cursor } : {}) }),
      ),
  });
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [content, setContent] = useState('');
  const [filename, setFilename] = useState<string | null>(null);
  const [basePath, setBasePath] = useState('');
  const [importName, setImportName] = useState('');
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [playlistId, setPlaylistId] = useState<number | null>(null);
  const [exportFormat, setExportFormat] = useState<'m3u8' | 'csv' | 'json' | 'xspf' | 'pls'>(
    'xspf',
  );
  const [sortField, setSortField] = useState<PlaylistSortField>('title');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [mergeIds, setMergeIds] = useState<number[]>([]);
  const [mergeName, setMergeName] = useState('');
  const [importSubmitted, setImportSubmitted] = useState(false);
  const [mergeSubmitted, setMergeSubmitted] = useState(false);

  const preview = useMutation(trpc.music.previewPlaylistImport.mutationOptions());
  const importFile = useMutation(trpc.music.importPlaylistFile.mutationOptions());
  const exportFile = useMutation(trpc.music.exportPlaylistFile.mutationOptions());
  const merge = useMutation(trpc.music.mergePlaylists.mutationOptions());
  const dedupe = useMutation(trpc.music.dedupePlaylist.mutationOptions());
  const sort = useMutation(trpc.music.sortPlaylist.mutationOptions());

  const allPlaylists = playlists.data ?? [];
  const selectedId = playlistId ?? allPlaylists[0]?.id ?? null;
  const selected = allPlaylists.find((playlist) => playlist.id === selectedId) ?? null;
  const stats = useQuery({
    ...trpc.music.playlistStats.queryOptions({ id: selectedId ?? 0 }),
    enabled: selectedId != null,
  });

  const invalidate = () => {
    fireAndForget(
      'invalidate music playlists queries',
      queryClient.invalidateQueries({ queryKey: trpc.music.playlists.queryKey() }),
    );
    fireAndForget(
      'invalidate music playlist stats queries',
      queryClient.invalidateQueries({ queryKey: trpc.music.playlistStats.queryKey() }),
    );
  };
  const onError = (error: { message: string }) =>
    toast.add({ type: 'error', title: error.message || t('music.playlistToolsFailed') });
  const importInput = {
    content,
    filename,
    basePath: basePath.trim() || null,
  };
  const importErrors = importSubmitted
    ? collectFormErrors([
        {
          fieldId: 'music-playlist-content',
          label: t('music.playlistContent'),
          message: content.trim() ? null : t('formFieldRequired'),
        },
      ])
    : [];
  const mergeErrors = mergeSubmitted
    ? collectFormErrors([
        {
          fieldId: 'music-playlist-merge-pick',
          label: t('music.playlistMerge'),
          message: mergeIds.length < 2 ? t('music.playlistMergePickTwo') : null,
        },
        {
          fieldId: 'music-playlist-merge-name',
          label: t('music.playlistMergeName'),
          message: mergeName.trim() ? null : t('formFieldRequired'),
        },
      ])
    : [];
  const requireContent = () => {
    setImportSubmitted(true);
    if (content.trim()) return true;
    focusFormField('music-playlist-content');
    return false;
  };
  const submitPreview = () => {
    if (requireContent()) preview.mutate(importInput, { onError });
  };
  const submitImport = () => {
    if (!requireContent()) return;
    importFile.mutate(
      { ...importInput, name: importName.trim() || null, skipDuplicates },
      {
        onError,
        onSuccess: (data) => {
          invalidate();
          setImportSubmitted(false);
          toast.add({
            type: 'success',
            title: t('music.playlistImported', {
              count: data.created.reduce((sum, item) => sum + item.matchedCount, 0),
              playlists: data.created.length,
            }),
          });
        },
      },
    );
  };
  const submitMerge = () => {
    setMergeSubmitted(true);
    if (mergeIds.length < 2) {
      focusFormField('music-playlist-merge-pick');
      return;
    }
    if (!mergeName.trim()) {
      focusFormField('music-playlist-merge-name');
      return;
    }
    merge.mutate(
      { ids: mergeIds, name: mergeName.trim(), skipDuplicates },
      {
        onError,
        onSuccess: () => {
          invalidate();
          setMergeIds([]);
          setMergeName('');
          setMergeSubmitted(false);
          toast.add({ type: 'success', title: t('music.playlistMerged') });
        },
      },
    );
  };

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <p className="text-sm text-muted-foreground">{t('music.playlistToolsHint')}</p>

      <section className="flex flex-col gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-medium">
          <FileUp className="size-4" /> {t('music.playlistImport')}
        </h3>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            type="button"
            className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
            onClick={() => fileRef.current?.click()}
          >
            {t('music.playlistChooseFile')}
          </Button>
          {filename && <span className="text-sm text-muted-foreground">{filename}</span>}
          <input
            ref={fileRef}
            type="file"
            accept=".m3u,.m3u8,.pls,.xspf,.csv,.tsv,.json,.txt,.xml"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              fireAndForget(
                'read music playlist import file',
                file.text().then((text) => {
                  setContent(text);
                  setFilename(file.name);
                  preview.reset();
                }),
              );
            }}
          />
        </div>
        <label className="flex flex-col gap-1 text-sm" htmlFor="music-playlist-content">
          <span>
            {t('music.playlistContent')}
            <RequiredMark />
          </span>
          <textarea
            id="music-playlist-content"
            aria-required
            aria-invalid={importErrors.length ? true : undefined}
            aria-describedby={importErrors.length ? 'music-playlist-content-error' : undefined}
            value={content}
            onChange={(event) => {
              setContent(event.target.value);
              setFilename(null);
            }}
            placeholder={t('music.playlistPasteHint')}
            rows={5}
            className={`${inputClass} w-full font-mono text-xs`}
          />
          {importErrors.length ? (
            <span id="music-playlist-content-error" className="text-destructive">
              {importErrors[0]?.message}
            </span>
          ) : null}
        </label>
        <FormErrorSummary errors={importErrors} />
        <div className="flex flex-wrap gap-2">
          <input
            value={importName}
            onChange={(event) => setImportName(event.target.value)}
            placeholder={t('music.playlistImportName')}
            aria-label={t('music.playlistImportName')}
            className={inputClass}
          />
          <input
            value={basePath}
            onChange={(event) => setBasePath(event.target.value)}
            placeholder={t('music.playlistBasePath')}
            aria-label={t('music.playlistBasePath')}
            className={inputClass}
          />
          <label className="flex items-center gap-1.5 text-sm">
            <input
              type="checkbox"
              checked={skipDuplicates}
              onChange={(event) => setSkipDuplicates(event.target.checked)}
            />
            {t('music.playlistSkipDuplicates')}
          </label>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            type="button"
            disabled={preview.isPending}
            className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm disabled:opacity-50"
            onClick={submitPreview}
          >
            {t('music.playlistPreview')}
          </Button>
          <Button
            variant="default"
            size="default"
            type="button"
            disabled={importFile.isPending}
            className="rounded-md bg-primary px-2 py-1.5 text-sm text-primary-foreground disabled:opacity-50"
            onClick={submitImport}
          >
            {t('music.playlistImportAction')}
          </Button>
        </div>
        {preview.data && (
          <div className="flex flex-col gap-2 text-sm">
            <p className="text-muted-foreground">
              {t('music.playlistDetectedFormat', { format: preview.data.format })}
            </p>
            {preview.data.playlists.map((playlist) => (
              <div
                key={`${playlist.name ?? 'playlist'}-${playlist.total}-${playlist.matchedCount}`}
                className="rounded-md border p-2"
              >
                <p className="font-medium">
                  {playlist.name ?? t('music.playlistUntitled')} —{' '}
                  {t('music.playlistMatchSummary', {
                    matched: playlist.matchedCount,
                    total: playlist.total,
                  })}
                </p>
                {playlist.unmatched.length > 0 && (
                  <p className="text-muted-foreground">
                    {t('music.playlistUnmatched')}:{' '}
                    {playlist.unmatched
                      .slice(0, 8)
                      .map((item) => (item.artist ? `${item.artist} — ${item.title}` : item.title))
                      .join('; ')}
                    {playlist.unmatchedCount > 8 ? '…' : ''}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-medium">
          <ListMusic className="size-4" /> {t('music.playlistExportTools')}
        </h3>
        {allPlaylists.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('music.playlistToolsEmpty')}</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label={t('a11y.playlist')}
                value={selectedId ?? ''}
                onChange={(event) => setPlaylistId(Number(event.target.value))}
                className={inputClass}
              >
                {allPlaylists.map((playlist) => (
                  <option key={playlist.id} value={playlist.id}>
                    {playlist.name}
                    {playlist.kind === 'smart' ? ` (${t('music.smartPlaylist')})` : ''}
                  </option>
                ))}
              </select>
              <select
                aria-label={t('a11y.exportFormat')}
                value={exportFormat}
                onChange={(event) => setExportFormat(event.target.value as typeof exportFormat)}
                className={inputClass}
              >
                {(['xspf', 'm3u8', 'pls', 'csv', 'json'] as const).map((format) => (
                  <option key={format} value={format}>
                    {format.toUpperCase()}
                  </option>
                ))}
              </select>
              <Button
                variant="outline"
                size="sm"
                type="button"
                disabled={selectedId == null || exportFile.isPending}
                className="flex items-center gap-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm disabled:opacity-50"
                onClick={() => {
                  if (selectedId == null) return;
                  exportFile.mutate(
                    { id: selectedId, format: exportFormat },
                    {
                      onError,
                      onSuccess: (data) => downloadText(data.filename, data.content),
                    },
                  );
                }}
              >
                <Download className="size-4" /> {t('music.playlistExport')}
              </Button>
            </div>
            {stats.data && (
              <div className="flex items-center gap-3 text-sm text-muted-foreground">
                {stats.data.artworkUrls.length > 0 && (
                  <span className="grid size-12 shrink-0 grid-cols-2 overflow-hidden rounded-md">
                    {stats.data.artworkUrls.map((url) => (
                      <img key={url} src={url} alt="" className="size-full object-cover" />
                    ))}
                  </span>
                )}
                <span>
                  {t('music.playlistStatsSummary', {
                    count: stats.data.count,
                    duration: formatDuration(stats.data.totalDurationMs),
                    size: `${(stats.data.totalSizeBytes / 1_000_000).toFixed(1)} MB`,
                    lossless: stats.data.losslessCount,
                    duplicates: stats.data.duplicateCount,
                  })}
                </span>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                type="button"
                disabled={selectedId == null || selected?.kind === 'smart' || dedupe.isPending}
                className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm disabled:opacity-50"
                onClick={() => {
                  if (selectedId == null) return;
                  dedupe.mutate(
                    { id: selectedId },
                    {
                      onError,
                      onSuccess: (data) => {
                        invalidate();
                        toast.add({
                          type: 'success',
                          title: t('music.playlistDeduped', { count: data.removedCount }),
                        });
                      },
                    },
                  );
                }}
              >
                {t('music.playlistDedupe')}
              </Button>
              <select
                aria-label={t('a11y.sortBy')}
                value={sortField}
                onChange={(event) => setSortField(event.target.value as PlaylistSortField)}
                className={inputClass}
              >
                {PLAYLIST_SORT_FIELDS.map((field) => (
                  <option key={field} value={field}>
                    {t(`music.playlistSort_${field}`)}
                  </option>
                ))}
              </select>
              <select
                aria-label={t('a11y.sortBy')}
                value={sortDirection}
                onChange={(event) => setSortDirection(event.target.value as 'asc' | 'desc')}
                className={inputClass}
              >
                <option value="asc">{t('music.playlistSortAsc')}</option>
                <option value="desc">{t('music.playlistSortDesc')}</option>
              </select>
              <Button
                variant="outline"
                size="sm"
                type="button"
                disabled={selectedId == null || selected?.kind === 'smart' || sort.isPending}
                className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm disabled:opacity-50"
                onClick={() => {
                  if (selectedId == null) return;
                  sort.mutate(
                    { id: selectedId, field: sortField, direction: sortDirection },
                    {
                      onError,
                      onSuccess: () => {
                        invalidate();
                        toast.add({ type: 'success', title: t('music.playlistSorted') });
                      },
                    },
                  );
                }}
              >
                {t('music.playlistSortAction')}
              </Button>
            </div>
            {selected?.kind === 'smart' && (
              <p className="text-sm text-muted-foreground">{t('music.playlistSmartNote')}</p>
            )}
          </>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-medium">
          <GitMerge className="size-4" /> {t('music.playlistMerge')}
        </h3>
        <div id="music-playlist-merge-pick" tabIndex={-1} className="flex flex-col gap-1">
          {allPlaylists.map((playlist) => (
            <label key={playlist.id} className="flex items-center gap-1.5 text-sm">
              <input
                type="checkbox"
                checked={mergeIds.includes(playlist.id)}
                onChange={(event) =>
                  setMergeIds((current) =>
                    event.target.checked
                      ? [...current, playlist.id]
                      : current.filter((id) => id !== playlist.id),
                  )
                }
              />
              {playlist.name}
            </label>
          ))}
        </div>
        <FormErrorSummary errors={mergeErrors} />
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-sm" htmlFor="music-playlist-merge-name">
            <span>
              {t('music.playlistMergeName')}
              <RequiredMark />
            </span>
            <input
              id="music-playlist-merge-name"
              aria-required
              aria-invalid={
                mergeErrors.some((e) => e.fieldId === 'music-playlist-merge-name')
                  ? true
                  : undefined
              }
              aria-describedby={
                mergeErrors.some((e) => e.fieldId === 'music-playlist-merge-name')
                  ? 'music-playlist-merge-name-error'
                  : undefined
              }
              value={mergeName}
              onChange={(event) => setMergeName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') submitMerge();
              }}
              placeholder={t('music.playlistMergeName')}
              className={inputClass}
            />
            {mergeErrors
              .filter((e) => e.fieldId === 'music-playlist-merge-name')
              .map((e) => (
                <span
                  key={e.fieldId}
                  id="music-playlist-merge-name-error"
                  className="text-destructive"
                >
                  {e.message}
                </span>
              ))}
          </label>
          <Button
            variant="outline"
            size="sm"
            type="button"
            disabled={merge.isPending}
            className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm disabled:opacity-50"
            onClick={submitMerge}
          >
            {t('music.playlistMergeAction')}
          </Button>
        </div>
      </section>
    </div>
  );
}
