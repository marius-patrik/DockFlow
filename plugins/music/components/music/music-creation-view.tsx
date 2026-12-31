import { getMusicHost } from '../music-host/get-music-host';
import { fetchAllMusicPlaylistPages } from '../../functions/fetch-all-music-playlist-pages';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { toast } from '@dockflow/lib/components/ui/toast';
import { fetchAllKeysetPages } from '@dockflow/lib/fetch-all-keyset-pages';
import { formatExportDuration } from '@dockflow/lib/format-export-duration';
import {
  MUSIC_EXPORT_FORMATS,
  type MusicExportFormat,
} from '@dockflow/plugin-music/functions/music-creation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Disc3, Download, Scissors } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { fetchAllMusicPlaylistPages } from '../../functions/fetch-all-music-playlist-pages';
import { getMusicHost } from '../music-host/get-music-host';

/**
 * Music slice 13: creation tools view — trim/convert, ringtone and
 * sample clips from a server-resident track, and playlist-to-mixtape
 * export (single chaptered file + CUE sheet). Rendering is server-side
 * ffmpeg; results download in the browser and clips can be saved back
 * to the library.
 */

function downloadBase64(filename: string, mimeType: string, contentBase64: string) {
  const binary = atob(contentBase64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  const url = URL.createObjectURL(new Blob([bytes], { type: mimeType }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function downloadText(filename: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

const inputClass = 'rounded-md border bg-background px-2 py-1.5 text-sm';

export function MusicCreationView() {
  const { t } = useTranslation();
  const trpc = { music: getMusicHost().useMusicApi() };
  const client = { music: getMusicHost().useMusicClient() };
  const queryClient = useQueryClient();
  const library = useQuery({
    queryKey: trpc.music.library.queryKey(),
    queryFn: () =>
      fetchAllKeysetPages((cursor) =>
        client.music.library.query({ limit: 200, ...(cursor ? { cursor } : {}) }),
      ),
  });
  const playlists = useQuery({
    queryKey: trpc.music.playlists.queryKey(),
    queryFn: () =>
      fetchAllMusicPlaylistPages((cursor) =>
        client.music.playlists.query({ limit: 200, ...(cursor ? { cursor } : {}) }),
      ),
  });
  const serverTracks = (library.data ?? []).filter((track) => track.residency === 'server');

  const [trackId, setTrackId] = useState<number | null>(null);
  const [kind, setKind] = useState<'clip' | 'ringtone' | 'sample'>('ringtone');
  const [startSec, setStartSec] = useState(0);
  const [lengthSec, setLengthSec] = useState(30);
  const [fadeInSec, setFadeInSec] = useState(0);
  const [fadeOutSec, setFadeOutSec] = useState(2);
  const [normalise, setNormalise] = useState(true);
  const [format, setFormat] = useState<MusicExportFormat>('mp3');
  const [saveToLibrary, setSaveToLibrary] = useState(false);

  const [playlistId, setPlaylistId] = useState<number | null>(null);
  const [crossfadeSec, setCrossfadeSec] = useState(0);
  const [mixtapeFormat, setMixtapeFormat] = useState<'mp3' | 'm4a' | 'flac' | 'ogg' | 'opus'>(
    'mp3',
  );
  const [lastMixtape, setLastMixtape] = useState<{
    chapters: Array<{ index: number; title: string; artist: string; startSec: number }>;
    totalSec: number;
    skipped: Array<{ id: number; title: string }>;
  } | null>(null);

  const clip = useMutation(trpc.music.clipExport.mutationOptions());
  const convert = useMutation(trpc.music.convertTrack.mutationOptions());
  const mixtape = useMutation(trpc.music.mixtapeExport.mutationOptions());
  const busy = clip.isPending || convert.isPending || mixtape.isPending;
  const selectedTrackId = trackId ?? serverTracks[0]?.id ?? null;
  const manualPlaylists = (playlists.data ?? []).filter((playlist) => playlist.kind === 'manual');
  const selectedPlaylistId = playlistId ?? manualPlaylists[0]?.id ?? null;

  const onExported = (data: {
    filename: string;
    mimeType: string;
    contentBase64: string;
    savedTrackId?: number | null;
  }) => {
    downloadBase64(data.filename, data.mimeType, data.contentBase64);
    toast.add({ type: 'success', title: t('music.creationDone', { filename: data.filename }) });
    if (data.savedTrackId) {
      fireAndForget(
        'invalidate music library queries',
        queryClient.invalidateQueries({ queryKey: trpc.music.library.queryKey() }),
      );
    }
  };
  const onError = (error: { message: string }) =>
    toast.add({ type: 'error', title: error.message || t('music.creationFailed') });

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <p className="text-sm text-muted-foreground">{t('music.creationHint')}</p>

      <section className="flex flex-col gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-medium">
          <Scissors className="size-4" /> {t('music.creationClip')}
        </h3>
        {serverTracks.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('music.creationEmpty')}</p>
        ) : (
          <>
            <label className="flex flex-col gap-1 text-sm">
              {t('music.creationTrack')}
              <select
                value={selectedTrackId ?? ''}
                onChange={(event) => setTrackId(Number(event.target.value))}
                className={inputClass}
              >
                {serverTracks.map((track) => (
                  <option key={track.id} value={track.id}>
                    {track.artist ? `${track.artist} — ` : ''}
                    {track.title}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1 text-sm">
                {t('music.creationKind')}
                <select
                  value={kind}
                  onChange={(event) => setKind(event.target.value as typeof kind)}
                  className={inputClass}
                >
                  <option value="ringtone">{t('music.creationKind_ringtone')}</option>
                  <option value="sample">{t('music.creationKind_sample')}</option>
                  <option value="clip">{t('music.creationKind_clip')}</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-sm" htmlFor="music-creation-start">
                {t('music.creationStart')}
                <NumericInput
                  id="music-creation-start"
                  min={0}
                  step={0.1}
                  value={startSec}
                  onChange={setStartSec}
                  className="w-24"
                />
              </label>
              <label className="flex flex-col gap-1 text-sm" htmlFor="music-creation-length">
                {t('music.creationLength')}
                <NumericInput
                  id="music-creation-length"
                  min={1}
                  max={3600}
                  step={0.1}
                  value={lengthSec}
                  onChange={setLengthSec}
                  className="w-24"
                />
              </label>
              <label className="flex flex-col gap-1 text-sm" htmlFor="music-creation-fade-in">
                {t('music.creationFadeIn')}
                <NumericInput
                  id="music-creation-fade-in"
                  min={0}
                  max={30}
                  step={0.1}
                  value={fadeInSec}
                  onChange={setFadeInSec}
                  className="w-20"
                />
              </label>
              <label className="flex flex-col gap-1 text-sm" htmlFor="music-creation-fade-out">
                {t('music.creationFadeOut')}
                <NumericInput
                  id="music-creation-fade-out"
                  min={0}
                  max={30}
                  step={0.1}
                  value={fadeOutSec}
                  onChange={setFadeOutSec}
                  className="w-20"
                />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                {t('music.creationFormat')}
                <select
                  value={format}
                  onChange={(event) => setFormat(event.target.value as MusicExportFormat)}
                  className={inputClass}
                >
                  {MUSIC_EXPORT_FORMATS.map((value) => (
                    <option key={value} value={value}>
                      {value.toUpperCase()}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={normalise}
                  onChange={(event) => setNormalise(event.target.checked)}
                />
                {t('music.creationNormalise')}
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={saveToLibrary}
                  onChange={(event) => setSaveToLibrary(event.target.checked)}
                />
                {t('music.creationSaveToLibrary')}
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                type="button"
                disabled={busy || selectedTrackId === null}
                className="flex items-center gap-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm disabled:opacity-50"
                onClick={() => {
                  if (selectedTrackId === null) return;
                  clip.mutate(
                    {
                      trackId: selectedTrackId,
                      kind,
                      startSec,
                      endSec: startSec + lengthSec,
                      fadeInSec,
                      fadeOutSec,
                      normalise,
                      format,
                      bitrateKbps: null,
                      saveToLibrary,
                    },
                    { onSuccess: onExported, onError },
                  );
                }}
              >
                <Download className="size-4" /> {t('music.creationExportClip')}
              </Button>
              <Button
                variant="outline"
                size="sm"
                type="button"
                disabled={busy || selectedTrackId === null}
                className="flex items-center gap-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm disabled:opacity-50"
                onClick={() => {
                  if (selectedTrackId === null) return;
                  convert.mutate(
                    {
                      trackId: selectedTrackId,
                      format,
                      bitrateKbps: null,
                      fadeInSec,
                      fadeOutSec,
                      normalise,
                      saveToLibrary,
                    },
                    { onSuccess: onExported, onError },
                  );
                }}
              >
                <Download className="size-4" /> {t('music.creationConvert')}
              </Button>
            </div>
          </>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-medium">
          <Disc3 className="size-4" /> {t('music.creationMixtape')}
        </h3>
        {manualPlaylists.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('music.creationMixtapeEmpty')}</p>
        ) : (
          <>
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1 text-sm">
                {t('music.creationPlaylist')}
                <select
                  value={selectedPlaylistId ?? ''}
                  onChange={(event) => setPlaylistId(Number(event.target.value))}
                  className={inputClass}
                >
                  {manualPlaylists.map((playlist) => (
                    <option key={playlist.id} value={playlist.id}>
                      {playlist.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-sm" htmlFor="music-creation-crossfade">
                {t('music.creationCrossfade')}
                <NumericInput
                  id="music-creation-crossfade"
                  min={0}
                  max={30}
                  step={0.1}
                  value={crossfadeSec}
                  onChange={setCrossfadeSec}
                  className="w-20"
                />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                {t('music.creationFormat')}
                <select
                  value={mixtapeFormat}
                  onChange={(event) => setMixtapeFormat(event.target.value as typeof mixtapeFormat)}
                  className={inputClass}
                >
                  {(['mp3', 'm4a', 'flac', 'ogg', 'opus'] as const).map((value) => (
                    <option key={value} value={value}>
                      {value.toUpperCase()}
                    </option>
                  ))}
                </select>
              </label>
              <Button
                variant="outline"
                size="sm"
                type="button"
                disabled={busy || selectedPlaylistId === null}
                className="flex items-center gap-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm disabled:opacity-50"
                onClick={() => {
                  if (selectedPlaylistId === null) return;
                  mixtape.mutate(
                    {
                      playlistId: selectedPlaylistId,
                      trackIds: [],
                      title: 'Mixtape',
                      format: mixtapeFormat,
                      bitrateKbps: null,
                      crossfadeSec,
                      normalise,
                    },
                    {
                      onSuccess: (data) => {
                        onExported(data);
                        downloadText(data.filename.replace(/\.[^.]+$/, '.cue'), data.cueSheet);
                        setLastMixtape(data);
                      },
                      onError,
                    },
                  );
                }}
              >
                <Download className="size-4" /> {t('music.creationExportMixtape')}
              </Button>
            </div>
            {lastMixtape && (
              <div className="flex flex-col gap-1 text-sm">
                <p className="text-muted-foreground">
                  {t('music.creationMixtapeSummary', {
                    count: lastMixtape.chapters.length,
                    duration: formatExportDuration(lastMixtape.totalSec),
                  })}
                </p>
                <ol className="flex flex-col">
                  {lastMixtape.chapters.map((chapter) => (
                    <li
                      key={chapter.index}
                      className="flex items-center gap-2 rounded-md px-2 py-1 hover:bg-muted"
                    >
                      <span className="w-14 shrink-0 text-xs text-muted-foreground">
                        {formatExportDuration(chapter.startSec)}
                      </span>
                      <span className="min-w-0 flex-1 truncate">
                        {chapter.title}
                        {chapter.artist ? (
                          <span className="text-muted-foreground"> — {chapter.artist}</span>
                        ) : null}
                      </span>
                    </li>
                  ))}
                </ol>
                {lastMixtape.skipped.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    {t('music.creationSkipped', {
                      titles: lastMixtape.skipped.map((item) => item.title).join(', '),
                    })}
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </section>
      {busy && <p className="text-sm text-muted-foreground">{t('music.creationRendering')}</p>}
    </div>
  );
}
