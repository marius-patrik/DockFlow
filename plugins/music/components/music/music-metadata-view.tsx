import { endpointMediaUrl } from '@dockflow/plugin-remote/functions/remote-servers/endpoint-media-url';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Disc3, Tags, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { RequiredMark } from '@/components/required-mark';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';
import { deriveSortName } from '../../functions/music-metadata-depth/derive-sort-name';
import { splitArtists } from '../../functions/music-metadata-depth/split-artists';

import { getMusicHost } from '../music-host/get-music-host';
type UndoEntries = Array<Record<string, unknown>>;

function displayValue(value: unknown): string {
  if (value == null || value === '' || value === false) return '—';
  if (Array.isArray(value)) return value.join(', ') || '—';
  return String(value);
}

/**
 * Music slice 29: Metadata & artwork depth for the current track —
 * extended fields, embedded lyrics/ReplayGain/identifiers, file-vs-
 * database conflicts with refresh, artwork replace/remove/embed,
 * copy-on-write tag write-back, MusicBrainz auto-tag, genre tree
 * rename/merge, filename-pattern preview and split-artist rules.
 * Every action is the same music.* procedure MCP agents use; every
 * mutation returns undo entries surfaced as an Undo button.
 */
export function MusicMetadataView(props: { trackId: number | null; trackTitle: string }) {
  const { t } = useTranslation();
  const trpc = { music: getMusicHost().useMusicApi() };
  const queryClient = useQueryClient();
  const [undo, setUndo] = useState<UndoEntries>([]);
  const [artworkUrl, setArtworkUrl] = useState('');
  const [embed, setEmbed] = useState(false);
  const [showCandidates, setShowCandidates] = useState(false);
  const [genreFrom, setGenreFrom] = useState('');
  const [genreTo, setGenreTo] = useState('');
  const [artworkSubmitted, setArtworkSubmitted] = useState(false);
  const [genreSubmitted, setGenreSubmitted] = useState(false);
  const artworkErrors = artworkSubmitted
    ? collectFormErrors([
        {
          fieldId: 'music-artwork-url',
          label: t('music.metadataArtworkUrl'),
          message: artworkUrl.trim() ? null : t('formFieldRequired'),
        },
      ])
    : [];
  const genreErrors = genreSubmitted
    ? collectFormErrors([
        {
          fieldId: 'music-genre-from',
          label: t('music.metadataGenreFrom'),
          message: genreFrom.trim() ? null : t('formFieldRequired'),
        },
        {
          fieldId: 'music-genre-to',
          label: t('music.metadataGenreTo'),
          message: genreTo.trim() ? null : t('formFieldRequired'),
        },
      ])
    : [];
  const [pattern, setPattern] = useState('%albumartist%/%album%/%disc%-%track% %artist% - %title%');
  const [patternFilename, setPatternFilename] = useState('');
  const [splitRules, setSplitRules] = useState({
    featuring: true,
    ampersand: true,
    comma: false,
    x: false,
    with: false,
    versus: false,
    semicolon: true,
  });

  const detail = useQuery({
    ...trpc.music.trackMetadataDetail.queryOptions({ id: props.trackId ?? 0 }),
    enabled: props.trackId !== null,
  });
  const genreTree = useQuery(trpc.music.genreTree.queryOptions());
  const candidates = useQuery({
    ...trpc.music.autoTagCandidates.queryOptions({ id: props.trackId ?? 0 }),
    enabled: props.trackId !== null && showCandidates,
  });
  const filename = useQuery({
    ...trpc.music.filenamePattern.queryOptions({
      pattern,
      filename: patternFilename || undefined,
      id: props.trackId ?? undefined,
    }),
    enabled: pattern.trim().length > 0,
  });

  const refreshAll = () => {
    fireAndForget(
      'invalidate music library queries',
      queryClient.invalidateQueries({ queryKey: trpc.music.library.queryKey() }),
    );
    fireAndForget(
      'invalidate music genre tree queries',
      queryClient.invalidateQueries({ queryKey: trpc.music.genreTree.queryKey() }),
    );
    if (props.trackId !== null) {
      fireAndForget(
        'invalidate music track metadata detail queries',
        queryClient.invalidateQueries({
          queryKey: trpc.music.trackMetadataDetail.queryKey({ id: props.trackId }),
        }),
      );
    }
  };
  const onDone = (entries: unknown, message: string) => {
    if (Array.isArray(entries) && entries.length) setUndo(entries as UndoEntries);
    toast.add({ type: 'success', title: message });
    refreshAll();
  };
  const onError = (error: { message: string }) =>
    toast.add({ type: 'error', title: error.message });

  const refreshFile = useMutation(trpc.music.refreshTrackFileMetadata.mutationOptions());
  const writeTags = useMutation(trpc.music.writeTrackTags.mutationOptions());
  const setArtwork = useMutation(trpc.music.setTrackArtwork.mutationOptions());
  const applyAutoTag = useMutation(trpc.music.applyAutoTag.mutationOptions());
  const identifyTrack = useMutation(trpc.music.identifyTrack.mutationOptions());
  const renameGenre = useMutation(trpc.music.renameGenre.mutationOptions());
  const undoEdit = useMutation(trpc.music.undoMetadataEdit.mutationOptions());

  const track = detail.data?.track;
  const extended = detail.data?.extended;

  const uploadArtwork = async (file: File) => {
    if (props.trackId === null) return;
    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = '';
    for (let index = 0; index < bytes.length; index += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
    }
    setArtwork.mutate(
      { ids: [props.trackId], source: { kind: 'upload', base64: btoa(binary) }, embed },
      {
        onSuccess: (data) => onDone(data.undo, t('music.metadataArtworkDone')),
        onError,
      },
    );
  };

  const extendedRows: Array<[string, unknown]> = extended
    ? [
        [t('music.field_artists'), extended.artists],
        [t('music.field_barcode'), extended.barcode],
        [t('music.field_catalogueNumber'), extended.catalogueNumber],
        [t('music.field_label'), extended.label],
        [t('music.field_copyright'), extended.copyright],
        [t('music.field_compilation'), extended.compilation ? t('music.yes') : ''],
        [t('music.field_work'), extended.work],
        [t('music.field_movement'), extended.movement],
        [t('music.field_conductor'), extended.conductor],
        [t('music.field_orchestra'), extended.orchestra],
        [t('music.field_soloist'), extended.soloist],
        [
          t('music.field_artistSort'),
          extended.artistSort || (track ? deriveSortName(track.artist) : ''),
        ],
        [
          t('music.field_albumSort'),
          extended.albumSort || (track ? deriveSortName(track.album) : ''),
        ],
        [
          t('music.field_titleSort'),
          extended.titleSort || (track ? deriveSortName(track.title) : ''),
        ],
        [t('music.field_musicBrainzRecordingId'), extended.musicBrainzRecordingId],
        [t('music.field_musicBrainzReleaseId'), extended.musicBrainzReleaseId],
        [t('music.field_musicBrainzArtistId'), extended.musicBrainzArtistId],
        [t('music.field_replayGainTrackGainDb'), extended.replayGainTrackGainDb],
        [t('music.field_replayGainTrackPeak'), extended.replayGainTrackPeak],
        [t('music.field_replayGainAlbumGainDb'), extended.replayGainAlbumGainDb],
        [t('music.field_replayGainAlbumPeak'), extended.replayGainAlbumPeak],
        [t('music.field_tagPlayCount'), extended.tagPlayCount || ''],
        [t('music.metadataGenrePath'), extended.genrePath.join(' / ')],
        [t('music.metadataArtworkSource'), extended.artworkSource],
      ]
    : [];

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="flex items-center gap-2 text-base font-semibold">
          <Tags className="size-5" /> {t('music.metadata')}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">{t('music.metadataHint')}</p>
      </div>

      {undo.length > 0 && (
        <Button
          variant="plain"
          size="none"
          type="button"
          className="flex w-fit items-center gap-2 rounded-md border px-3 py-1.5 text-sm font-medium"
          onClick={() =>
            undoEdit.mutate(
              { entries: undo as never },
              {
                onSuccess: () => {
                  setUndo([]);
                  toast.add({ type: 'success', title: t('music.metadataUndone') });
                  refreshAll();
                },
                onError,
              },
            )
          }
        >
          <Undo2 className="size-4" /> {t('music.metadataUndo')}
        </Button>
      )}

      {props.trackId === null ? (
        <p className="text-sm text-muted-foreground">{t('music.metadataNoTrack')}</p>
      ) : detail.isLoading ? (
        <p className="text-sm text-muted-foreground">{t('music.loading')}</p>
      ) : track && extended ? (
        <>
          <section className="rounded-md border p-3">
            <div className="flex flex-wrap gap-4">
              {track.artworkUrl ? (
                <img
                  src={endpointMediaUrl(track.artworkUrl)}
                  alt=""
                  className="size-28 rounded-md object-cover"
                />
              ) : (
                <span className="flex size-28 items-center justify-center rounded-md bg-muted">
                  <Disc3 className="size-8 text-muted-foreground" />
                </span>
              )}
              {detail.data?.artistImageUrl && (
                <img
                  src={endpointMediaUrl(detail.data.artistImageUrl)}
                  alt=""
                  className="size-28 rounded-md object-cover"
                />
              )}
              <div className="min-w-0 flex-1">
                <p className="font-medium">{track.title || props.trackTitle}</p>
                <p className="text-sm text-muted-foreground">
                  {track.artist} · {track.album}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t('music.metadataPictures', {
                    count: detail.data?.pictures.length ?? 0,
                    booklet: extended.bookletObjects.length,
                  })}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t('music.metadataFilenamePreview')}: {detail.data?.filenamePreview}
                </p>
              </div>
            </div>
            <dl className="mt-3 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
              {extendedRows.map(([label, value]) => (
                <div key={label} className="flex min-w-0 gap-2">
                  <dt className="shrink-0 text-muted-foreground">{label}</dt>
                  <dd className="min-w-0 truncate">{displayValue(value)}</dd>
                </div>
              ))}
            </dl>
            {extended.lyrics && (
              <div className="mt-3">
                <p className="text-sm font-medium">
                  {t('music.field_embeddedLyrics')}
                  {extended.lyricsSynced ? ` · ${t('music.metadataSynced')}` : ''}
                </p>
                <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap rounded-md bg-muted p-2 text-xs">
                  {extended.lyrics}
                </pre>
              </div>
            )}
          </section>

          <section className="rounded-md border p-3">
            <p className="mb-2 text-sm font-medium">{t('music.metadataConflicts')}</p>
            {detail.data?.conflicts.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-start text-sm">
                  <thead>
                    <tr className="text-muted-foreground">
                      <th className="py-1 pe-3 font-normal">{t('music.metadataField')}</th>
                      <th className="py-1 pe-3 font-normal">{t('music.metadataDatabase')}</th>
                      <th className="py-1 font-normal">{t('music.metadataFile')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.data.conflicts.map((conflict) => (
                      <tr key={conflict.field} className="border-t">
                        <td className="py-1 pe-3">{conflict.field}</td>
                        <td className="max-w-56 truncate py-1 pe-3">
                          {displayValue(conflict.databaseValue)}
                        </td>
                        <td className="max-w-56 truncate py-1">
                          {displayValue(conflict.fileValue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{t('music.metadataNoConflicts')}</p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              {(['none', 'fill-missing', 'file-wins'] as const).map((apply) => (
                <Button
                  variant="plain"
                  size="none"
                  key={apply}
                  type="button"
                  disabled={refreshFile.isPending}
                  className="rounded-md border px-3 py-1.5 text-sm disabled:opacity-50"
                  onClick={() =>
                    refreshFile.mutate(
                      { id: track.id, apply },
                      {
                        onSuccess: (data) => onDone(data.undo, t('music.metadataRefreshed')),
                        onError,
                      },
                    )
                  }
                >
                  {t(`music.metadataRefresh_${apply}`)}
                </Button>
              ))}
              <Button
                variant="plain"
                size="none"
                type="button"
                disabled={writeTags.isPending}
                className="rounded-md border px-3 py-1.5 text-sm font-medium disabled:opacity-50"
                onClick={() =>
                  writeTags.mutate(
                    { ids: [track.id] },
                    {
                      onSuccess: (data) => {
                        const failed = data.results.find((result) => !result.ok);
                        if (failed)
                          onError(new Error(failed.error ?? t('music.metadataWriteFailed')));
                        else onDone(data.undo, t('music.metadataWritten'));
                      },
                      onError,
                    },
                  )
                }
              >
                {t('music.metadataWriteTags')}
              </Button>
            </div>
          </section>

          <section className="rounded-md border p-3">
            <p className="mb-2 text-sm font-medium">{t('music.metadataArtwork')}</p>
            <FormErrorSummary errors={artworkErrors} />
            <div className="flex flex-wrap items-end gap-2">
              <div className="grid min-w-56 flex-1 gap-1">
                <label htmlFor="music-artwork-url" className="text-xs font-medium">
                  {t('music.metadataArtworkUrl')}
                  <RequiredMark />
                </label>
                <input
                  id="music-artwork-url"
                  value={artworkUrl}
                  aria-required
                  aria-invalid={artworkErrors.length > 0 || undefined}
                  aria-describedby={
                    artworkErrors.length > 0 ? 'music-artwork-url-error' : undefined
                  }
                  onChange={(event) => setArtworkUrl(event.target.value)}
                  placeholder={t('music.metadataArtworkUrl')}
                  className="rounded-md border bg-background px-2 py-1.5 text-sm"
                />
                {artworkErrors[0] ? (
                  <p id="music-artwork-url-error" className="text-xs text-destructive">
                    {artworkErrors[0].message}
                  </p>
                ) : null}
              </div>
              <Button
                variant="plain"
                size="none"
                type="button"
                disabled={setArtwork.isPending}
                className="rounded-md border px-3 py-1.5 text-sm disabled:opacity-50"
                onClick={() => {
                  setArtworkSubmitted(true);
                  if (!artworkUrl.trim()) {
                    focusFormField('music-artwork-url');
                    return;
                  }
                  setArtwork.mutate(
                    { ids: [track.id], source: { kind: 'url', url: artworkUrl.trim() }, embed },
                    {
                      onSuccess: (data) => {
                        setArtworkSubmitted(false);
                        onDone(data.undo, t('music.metadataArtworkDone'));
                      },
                      onError,
                    },
                  );
                }}
              >
                {t('music.metadataArtworkFromUrl')}
              </Button>
              <label className="cursor-pointer rounded-md border px-3 py-1.5 text-sm">
                {t('music.metadataArtworkUpload')}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void uploadArtwork(file);
                    event.target.value = '';
                  }}
                />
              </label>
              <Button
                variant="plain"
                size="none"
                type="button"
                disabled={setArtwork.isPending}
                className="rounded-md border px-3 py-1.5 text-sm disabled:opacity-50"
                onClick={() =>
                  setArtwork.mutate(
                    { ids: [track.id], source: { kind: 'coverArtArchive' }, embed },
                    {
                      onSuccess: (data) => onDone(data.undo, t('music.metadataArtworkDone')),
                      onError,
                    },
                  )
                }
              >
                {t('music.metadataArtworkArchive')}
              </Button>
              <Button
                variant="plain"
                size="none"
                type="button"
                disabled={setArtwork.isPending}
                className="rounded-md border px-3 py-1.5 text-sm disabled:opacity-50"
                onClick={() =>
                  setArtwork.mutate(
                    { ids: [track.id], source: { kind: 'remove' }, embed },
                    {
                      onSuccess: (data) => onDone(data.undo, t('music.metadataArtworkDone')),
                      onError,
                    },
                  )
                }
              >
                {t('music.metadataArtworkRemove')}
              </Button>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={embed}
                  onChange={(event) => setEmbed(event.target.checked)}
                />
                {t('music.metadataEmbed')}
              </label>
            </div>
          </section>

          <section className="rounded-md border p-3">
            <div className="mb-2 flex items-center gap-2">
              <p className="flex-1 text-sm font-medium">{t('music.metadataAutoTag')}</p>
              <Button
                variant="plain"
                size="none"
                type="button"
                className="rounded-md border px-3 py-1.5 text-sm"
                onClick={() => setShowCandidates(true)}
              >
                {t('music.metadataFindCandidates')}
              </Button>
              <Button
                variant="plain"
                size="none"
                type="button"
                disabled={identifyTrack.isPending}
                className="rounded-md border px-3 py-1.5 text-sm disabled:opacity-50"
                onClick={() =>
                  identifyTrack.mutate(
                    { id: track.id },
                    {
                      onSuccess: (data) => {
                        if (!data.matches.length) {
                          toast.add({ title: t('music.metadataIdentifyNoMatch') });
                        }
                      },
                      onError,
                    },
                  )
                }
              >
                {identifyTrack.isPending
                  ? t('music.metadataIdentifying')
                  : t('music.metadataIdentify')}
              </Button>
            </div>
            {identifyTrack.data?.matches.map((match) => (
              <div
                key={`${match.acoustId}-${match.recordingId ?? ''}`}
                className="flex flex-wrap items-center gap-2 border-t py-2 text-sm first:border-t-0"
              >
                <span className="rounded bg-muted px-1.5 py-0.5 text-xs">
                  {Math.round(match.score * 100)}%
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {match.title ?? t('music.metadataIdentifyUntitled')}
                  {match.artists.length ? ` · ${match.artists.join(', ')}` : ''}
                  {match.releaseGroupTitles.length ? ` · ${match.releaseGroupTitles[0]}` : ''}
                </span>
                {match.recordingId ? (
                  <Button
                    variant="plain"
                    size="none"
                    type="button"
                    disabled={applyAutoTag.isPending}
                    className="rounded-md border px-3 py-1.5 text-sm disabled:opacity-50"
                    onClick={() =>
                      applyAutoTag.mutate(
                        {
                          id: track.id,
                          recordingId: match.recordingId as string,
                          fields: ['title', 'artist', 'album', 'year'],
                        },
                        {
                          onSuccess: (data) => onDone(data.undo, t('music.metadataAutoTagged')),
                          onError,
                        },
                      )
                    }
                  >
                    {t('music.metadataApply')}
                  </Button>
                ) : null}
              </div>
            ))}
            {candidates.isFetching && (
              <p className="text-sm text-muted-foreground">{t('music.loading')}</p>
            )}
            {candidates.data?.candidates.map((candidate) => (
              <div
                key={candidate.recordingId}
                className="flex flex-wrap items-center gap-2 border-t py-2 text-sm first:border-t-0"
              >
                <span className="rounded bg-muted px-1.5 py-0.5 text-xs">{candidate.score}</span>
                <span className="min-w-0 flex-1 truncate">
                  {candidate.title} · {candidate.artist} · {candidate.album}
                  {candidate.year ? ` (${candidate.year})` : ''}
                </span>
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  disabled={applyAutoTag.isPending}
                  className="rounded-md border px-3 py-1.5 text-sm disabled:opacity-50"
                  onClick={() =>
                    applyAutoTag.mutate(
                      {
                        id: track.id,
                        recordingId: candidate.recordingId,
                        fields: [
                          'title',
                          'artist',
                          'album',
                          'year',
                          'isrc',
                          'barcode',
                          'catalogueNumber',
                          'label',
                          'musicBrainzIds',
                        ],
                      },
                      {
                        onSuccess: (data) => onDone(data.undo, t('music.metadataAutoTagged')),
                        onError,
                      },
                    )
                  }
                >
                  {t('music.metadataApply')}
                </Button>
              </div>
            ))}
            {candidates.data && (
              <p className="mt-1 text-xs text-muted-foreground">{candidates.data.attribution}</p>
            )}
          </section>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">{t('music.metadataNoTrack')}</p>
      )}

      <section className="rounded-md border p-3">
        <p className="mb-2 text-sm font-medium">{t('music.metadataGenreTree')}</p>
        <ul className="text-sm">
          {(genreTree.data?.tree ?? []).map((node) => (
            <li key={node.path.join('/')}>
              {node.name} <span className="text-muted-foreground">({node.count})</span>
              {node.children.length > 0 && (
                <ul className="ms-4">
                  {node.children.map((child) => (
                    <li key={child.path.join('/')}>
                      {child.name} <span className="text-muted-foreground">({child.count})</span>
                      {child.children.length > 0 && (
                        <ul className="ms-4">
                          {child.children.map((leaf) => (
                            <li key={leaf.path.join('/')}>
                              {leaf.name}{' '}
                              <span className="text-muted-foreground">({leaf.count})</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
        <div className="mt-3">
          <FormErrorSummary errors={genreErrors} />
        </div>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <div className="grid gap-1">
            <label htmlFor="music-genre-from" className="text-xs font-medium">
              {t('music.metadataGenreFrom')}
              <RequiredMark />
            </label>
            <input
              id="music-genre-from"
              value={genreFrom}
              aria-required
              aria-invalid={genreErrors.some((e) => e.fieldId === 'music-genre-from') || undefined}
              aria-describedby={
                genreErrors.some((e) => e.fieldId === 'music-genre-from')
                  ? 'music-genre-from-error'
                  : undefined
              }
              onChange={(event) => setGenreFrom(event.target.value)}
              placeholder={t('music.metadataGenreFrom')}
              className="rounded-md border bg-background px-2 py-1.5 text-sm"
            />
            {genreErrors.find((e) => e.fieldId === 'music-genre-from') ? (
              <p id="music-genre-from-error" className="text-xs text-destructive">
                {genreErrors.find((e) => e.fieldId === 'music-genre-from')?.message}
              </p>
            ) : null}
          </div>
          <div className="grid gap-1">
            <label htmlFor="music-genre-to" className="text-xs font-medium">
              {t('music.metadataGenreTo')}
              <RequiredMark />
            </label>
            <input
              id="music-genre-to"
              value={genreTo}
              aria-required
              aria-invalid={genreErrors.some((e) => e.fieldId === 'music-genre-to') || undefined}
              aria-describedby={
                genreErrors.some((e) => e.fieldId === 'music-genre-to')
                  ? 'music-genre-to-error'
                  : undefined
              }
              onChange={(event) => setGenreTo(event.target.value)}
              placeholder={t('music.metadataGenreTo')}
              className="rounded-md border bg-background px-2 py-1.5 text-sm"
            />
            {genreErrors.find((e) => e.fieldId === 'music-genre-to') ? (
              <p id="music-genre-to-error" className="text-xs text-destructive">
                {genreErrors.find((e) => e.fieldId === 'music-genre-to')?.message}
              </p>
            ) : null}
          </div>
          <Button
            variant="plain"
            size="none"
            type="button"
            disabled={renameGenre.isPending}
            className="rounded-md border px-3 py-1.5 text-sm disabled:opacity-50"
            onClick={() => {
              setGenreSubmitted(true);
              if (!genreFrom.trim() || !genreTo.trim()) {
                focusFormField(!genreFrom.trim() ? 'music-genre-from' : 'music-genre-to');
                return;
              }
              renameGenre.mutate(
                { from: genreFrom.trim(), to: genreTo.trim() },
                {
                  onSuccess: (data) => {
                    setGenreSubmitted(false);
                    onDone(data.undo, t('music.metadataGenreRenamed', { count: data.renamed }));
                  },
                  onError,
                },
              );
            }}
          >
            {t('music.metadataGenreRename')}
          </Button>
        </div>
      </section>

      <section className="rounded-md border p-3">
        <p className="mb-2 text-sm font-medium">{t('music.metadataFilenamePattern')}</p>
        <div className="flex flex-col gap-2">
          <input
            value={pattern}
            onChange={(event) => setPattern(event.target.value)}
            aria-label={t('music.metadataFilenamePattern')}
            className="rounded-md border bg-background px-2 py-1.5 font-mono text-sm"
          />
          <p className="text-sm text-muted-foreground">
            {t('music.metadataFilenamePreview')}: {filename.data?.preview || '—'}
          </p>
          <input
            value={patternFilename}
            onChange={(event) => setPatternFilename(event.target.value)}
            placeholder={t('music.metadataFilenameParse')}
            aria-label={t('music.metadataFilenameParse')}
            className="rounded-md border bg-background px-2 py-1.5 text-sm"
          />
          {filename.data?.parsed && (
            <p className="font-mono text-xs text-muted-foreground">
              {JSON.stringify(filename.data.parsed)}
            </p>
          )}
        </div>
      </section>

      {track && (
        <section className="rounded-md border p-3">
          <p className="mb-2 text-sm font-medium">{t('music.metadataSplitArtists')}</p>
          <div className="flex flex-wrap gap-3 text-sm">
            {(Object.keys(splitRules) as Array<keyof typeof splitRules>).map((rule) => (
              <label key={rule} className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={splitRules[rule]}
                  onChange={(event) =>
                    setSplitRules((current) => ({ ...current, [rule]: event.target.checked }))
                  }
                />
                {t(`music.metadataSplit_${rule}`)}
              </label>
            ))}
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            {track.artist} → {splitArtists(track.artist, splitRules).join(' · ') || '—'}
          </p>
        </section>
      )}
    </div>
  );
}
