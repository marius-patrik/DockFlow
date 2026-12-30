import { getMusicHost } from '../music-host/get-music-host';

/** Music panel shell integration, target actions and imports (split from ../MusicPanel.tsx). */

import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useContextActions } from '@dockflow/lib/context-target';
import { useOmnibarContribution } from '@dockflow/lib/omnibar';
import { getSettingsValues } from '@dockflow/lib/settings';
import { type ToolbarAction, useToolbarContributions } from '@dockflow/lib/toolbar';
import { useToolbarFocus } from '@dockflow/lib/toolbar-focus';
import { useMutation } from '@tanstack/react-query';
import {
  Heart,
  ListMusic,
  ListPlus,
  Music2,
  Pause,
  Pencil,
  Play,
  Repeat,
  Repeat1,
  Send,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useEffectEvent, useRef } from 'react';
import { useMusicDevices } from '@/components/music/use-music-devices';
import { toast } from '@/components/ui/toast';
import { buildMusicOmnibarSuggestions } from '@/lib/build-music-omnibar-suggestions';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { makeContextItem } from '@/lib/context-bus';
import { getSettingsValues } from '@/lib/get-settings-values';
import { musicContextBody } from '@/lib/music-context-body';
import { musicContextType } from '@/lib/music-context-type';
import type { MusicQueueItem } from '@/lib/music-queue';
import {
  MUSIC_COMMANDS,
  type MusicFocusTarget,
  type MusicShellCommand,
  type MusicTargetKind,
} from '@/lib/music-shell';
import { musicTargetActionIds } from '@/lib/music-target-action-ids';
import { musicTargetFromPayload } from '@/lib/music-target-from-payload';
import { musicTargetKey } from '@/lib/music-target-key';
import { nextRepeatMode } from '@/lib/next-repeat-mode';
import { parseMusicOmnibarCommand } from '@/lib/parse-music-omnibar-command';
import { pickAutoTagCandidate } from '@/lib/pick-auto-tag-candidate';
import { publishMusicNowPlaying } from '@/lib/publish-music-now-playing';
import { registerMusicPlaybackHandler } from '@/lib/register-music-playback-handler';
import { registerMusicShellHandler } from '@/lib/register-music-shell-handler';
import { resolveMusicSettings } from '@/lib/resolve-music-settings';
import { sendItemsToComposer } from '@/lib/send-items-to-composer';
import type { ToolbarAction } from '@/lib/toolbar';
import { useContextActions } from '@/lib/use-context-actions';
import { useOmnibarContribution } from '@/lib/use-omnibar-contribution';
import { useToolbarContributions } from '@/lib/use-toolbar-contributions';
import { useToolbarFocus } from '@/lib/use-toolbar-focus';
import { MusicCommandBinding } from './music-command-binding';
import type { MusicPanelCore } from './use-music-panel-core';
import type { MusicPanelPlayback } from './use-music-panel-playback';

export function useMusicPanelShell(ctx: MusicPanelCore & MusicPanelPlayback) {
  const {
    t,
    trpc,
    trpcClient,
    session,
    setQuery,
    setSubmitted,
    nowPlaying,
    playing,
    setLyricsFor,
    audioRef,
    graphRef,
    residency,
    queue,
    setQueue,
    view,
    setView,
    positionMs,
    durationMs,
    prefs,
    setPrefs,
    setMetadataTracks,
    focusedTarget,
    pendingPlayback,
    setPendingPlayback,
    library,
    registerClient,
    upload,
    remove,
    favourite,
    playlists,
    invalidateLibrary,
    seekBy,
    play,
    toggle,
    libraryById,
    queueItemFor,
    playQueueItem,
    playContext,
    stepQueue,
    enqueue,
  } = ctx;

  const transferPlayback = useMutation(trpc.music.transferPlayback.mutationOptions());
  const musicDevices = useMusicDevices({
    enabled: Boolean(session),
    getState: () => ({
      trackId: nowPlaying?.trackId ?? null,
      title: nowPlaying?.title ?? '',
      artist: nowPlaying?.artist ?? '',
      album: nowPlaying?.album ?? '',
      artworkUrl: nowPlaying?.artworkUrl ?? null,
      playing,
      positionSec: (audioRef.current?.currentTime ?? positionMs / 1000) || 0,
      durationSec: durationMs / 1000,
      volume: prefs.volume,
      muted: prefs.muted,
      queueLength: queue.items.length,
      queueIndex: queue.currentIndex,
      contextLabel: queue.contextLabel,
      outputLabel: '',
      outputLatencyMs: (graphRef.current?.ctx.outputLatency ?? 0) * 1000,
    }),
    handlers: {
      play: () => void audioRef.current?.play(),
      pause: () => audioRef.current?.pause(),
      toggle,
      next: () => stepQueue(1),
      previous: () => stepQueue(-1),
      seek: (sec) => {
        if (audioRef.current) audioRef.current.currentTime = sec;
      },
      volume: (volume) => setPrefs((current) => ({ ...current, volume, muted: false })),
      transfer: (command) => {
        const payload = command.transfer;
        if (!payload) return;
        const items = payload.items as MusicQueueItem[];
        setQueue({
          items,
          currentIndex: payload.currentIndex,
          contextLabel: payload.contextLabel,
          shuffle: payload.shuffle,
          repeat: payload.repeat,
        });
        setPrefs((current) => ({ ...current, volume: payload.volume, muted: false }));
        const item = items[payload.currentIndex];
        if (item) {
          playQueueItem(item, { resumeSec: payload.positionSec, autoplay: payload.playing });
          toast.add({ type: 'success', title: t('music.devicesTransferredHere') });
        }
      },
      headphonesRemoved: () => {
        if (playing) {
          audioRef.current?.pause();
          toast.add({ type: 'info', title: t('music.devicesHeadphonesRemoved') });
        }
      },
    },
  });

  const transferTo = (sourceDeviceId: string, targetDeviceId: string) => {
    if (queue.items.length === 0) {
      toast.add({ type: 'error', title: t('music.devicesNothingToTransfer') });
      return;
    }
    transferPlayback.mutate(
      {
        fromDeviceId: musicDevices.deviceId,
        sourceDeviceId,
        targetDeviceId,
        queue: {
          items: queue.items.map((item) => ({
            trackId: item.trackId ?? null,
            title: item.title,
            artist: item.artist,
            artworkUrl: item.artworkUrl ?? null,
            url: item.url ?? null,
            durationMs: item.durationMs ?? null,
          })),
          currentIndex: Math.max(0, queue.currentIndex),
          contextLabel: queue.contextLabel,
          shuffle: queue.shuffle,
          repeat: queue.repeat,
        },
      },
      {
        onSuccess: () => toast.add({ type: 'success', title: t('music.devicesTransferred') }),
        onError: (error) => toast.add({ type: 'error', title: error.message }),
      },
    );
  };

  // Slice 21 shell integration: publish now-playing for the
  // music-status element, register transport handler + rebindable
  // commands (palette-visible), omnibar library search.
  const runShellCommand = useCallback(
    (command: MusicShellCommand) => {
      if (command === 'toggle') toggle();
      else if (command === 'next') stepQueue(1);
      else if (command === 'previous') stepQueue(-1);
      else if (command === 'shuffle') setQueue((q) => ({ ...q, shuffle: !q.shuffle }));
      else if (command === 'repeat') setQueue((q) => ({ ...q, repeat: nextRepeatMode(q.repeat) }));
      else if (command === 'queue') setView('queue');
      else if (command === 'now') setView('now');
      else if (command === 'lyrics') {
        if (nowPlaying) setLyricsFor({ artist: nowPlaying.artist, title: nowPlaying.title });
        setView('now');
      } else if (command === 'favourite') {
        if (nowPlaying?.trackId != null) {
          const current = libraryById.get(nowPlaying.trackId);
          favourite.mutate(
            { id: nowPlaying.trackId, favourite: !current?.favourite },
            { onSuccess: () => void invalidateLibrary() },
          );
        }
      } else if (command === 'volume-up') {
        setPrefs((current) => ({
          ...current,
          volume: Math.min(1, current.volume + 0.1),
          muted: false,
        }));
      } else if (command === 'volume-down') {
        setPrefs((current) => ({ ...current, volume: Math.max(0, current.volume - 0.1) }));
      } else if (command === 'mute') {
        setPrefs((current) => ({ ...current, muted: !current.muted }));
      } else if (command === 'seek-forward') seekBy(10);
      else if (command === 'seek-back') seekBy(-10);
    },
    [
      toggle,
      stepQueue,
      nowPlaying,
      libraryById,
      favourite,
      invalidateLibrary,
      seekBy,
      setView,
      setPrefs,
      setQueue,
      setLyricsFor,
    ],
  );
  const shellHandlerRef = useRef(runShellCommand);
  shellHandlerRef.current = runShellCommand;
  useEffect(() => registerMusicShellHandler((command) => shellHandlerRef.current(command)), []);
  useEffect(() => {
    publishMusicNowPlaying(
      nowPlaying
        ? {
            title: nowPlaying.title,
            artist: nowPlaying.artist,
            album: nowPlaying.album ?? '',
            playing,
            shuffle: queue.shuffle,
            repeat: queue.repeat,
            queueLength: queue.items.length,
            queueIndex: queue.currentIndex,
            contextLabel: queue.contextLabel,
          }
        : null,
    );
  }, [nowPlaying, playing, queue]);
  useEffect(() => () => publishMusicNowPlaying(null), []);
  const musicCommandBindings = MUSIC_COMMANDS.map((def) => (
    <MusicCommandBinding key={def.id} def={def} handlerRef={shellHandlerRef} />
  ));
  useOmnibarContribution(
    'music',
    session
      ? {
          placeholder: t('music.shellOmnibarPlaceholder'),
          modeLabel: t('music.title'),
          icon: Music2,
          suggestions: (value) =>
            buildMusicOmnibarSuggestions(library.data ?? [], value).map((suggestion) => ({
              id: suggestion.id,
              label: suggestion.label,
              description: suggestion.description,
              icon: Music2,
              onSelect: () => {
                if (suggestion.command) runShellCommand(suggestion.command);
                else if (suggestion.trackId != null) {
                  const track = libraryById.get(suggestion.trackId);
                  if (track) playContext([queueItemFor(track)], 0, t('music.library'), 'library');
                }
              },
            })),
          onSubmit: (value) => {
            const command = parseMusicOmnibarCommand(value);
            if (command) runShellCommand(command);
            else {
              setQuery(value);
              setSubmitted(value.trim());
              setView('browse');
            }
          },
        }
      : null,
  );

  useToolbarContributions('music', {
    actions: [
      {
        id: 'music.toggle',
        label: playing ? 'Pause' : 'Play',
        icon: playing ? Pause : Play,
        disabled: !nowPlaying,
        onSelect: toggle,
      },
      {
        id: 'music.previous',
        label: t('music.previous'),
        icon: SkipBack,
        disabled: !queue.items.length,
        onSelect: () => stepQueue(-1),
      },
      {
        id: 'music.next',
        label: t('music.next'),
        icon: SkipForward,
        disabled: !queue.items.length,
        onSelect: () => stepQueue(1),
      },
      {
        id: 'music.queue',
        label: t('music.queue'),
        icon: ListMusic,
        onSelect: () => setView('queue'),
      },
      {
        id: 'music.shuffle',
        label: t('music.shuffle'),
        icon: Shuffle,
        disabled: !queue.items.length,
        onSelect: () => runShellCommand('shuffle'),
      },
      {
        id: 'music.repeat',
        label: t('music.repeat'),
        icon: queue.repeat === 'one' ? Repeat1 : Repeat,
        disabled: !queue.items.length,
        onSelect: () => runShellCommand('repeat'),
      },
      {
        id: 'music.lyrics',
        label: t('music.shellLyrics'),
        icon: Music2,
        disabled: !nowPlaying,
        onSelect: () => runShellCommand('lyrics'),
      },
      {
        id: 'music.send-to-agent',
        label: t('music.shellSendToAgent'),
        icon: Send,
        disabled: !nowPlaying,
        onSelect: () => {
          if (!nowPlaying) return;
          const context = musicContextBody({
            title: nowPlaying.title,
            artist: nowPlaying.artist,
            album: nowPlaying.album,
            queue: queue.items,
            contextLabel: queue.contextLabel,
          });
          getMusicHost().sendToComposer({
            label: context.label,
            targetType: 'music-track',
            body: context.body,
          });
        },
      },
    ],
    status: nowPlaying
      ? [{ id: 'music.now', label: `${nowPlaying.artist} — ${nowPlaying.title}`, icon: Music2 }]
      : [],
  });

  // Slice 22: focused-target toolbar actions + per-target context
  // menus (track/album/artist/playlist), cross-panel playback
  // requests (Explorer open-with, sidebar Music section).
  const targetTracks = (target: MusicFocusTarget) =>
    target.trackIds
      .map((id) => libraryById.get(id))
      .filter((track): track is NonNullable<typeof track> => Boolean(track));
  const targetActions = (target: MusicFocusTarget): ToolbarAction[] => {
    const tracks = targetTracks(target);
    const first = tracks[0];
    const handlers: Record<string, Partial<ToolbarAction>> = {
      'music.target.play': {
        label: target.kind === 'track' ? t('music.shellPlay') : t('music.playAll'),
        icon: Play,
        group: 'primary',
        priority: 110,
        onSelect: () =>
          playContext(
            tracks.map(queueItemFor),
            0,
            target.label,
            target.kind === 'track' ? 'other' : target.kind,
          ),
      },
      'music.target.play-next': {
        label: t('music.playNext'),
        icon: SkipForward,
        group: 'primary',
        priority: 105,
        onSelect: () => {
          for (const track of [...tracks].reverse()) enqueue(queueItemFor(track), true);
        },
      },
      'music.target.add-to-queue': {
        label: t('music.addToQueue'),
        icon: ListPlus,
        group: 'primary',
        priority: 100,
        onSelect: () => {
          for (const track of tracks) enqueue(queueItemFor(track), false);
        },
      },
      'music.target.favourite': {
        label: t('music.favourite'),
        icon: Heart,
        group: t('music.title'),
        onSelect: () => {
          if (first)
            favourite.mutate(
              { id: first.id, favourite: !first.favourite },
              { onSuccess: () => void invalidateLibrary() },
            );
        },
      },
      'music.target.edit-metadata': {
        label: t('music.editMetadata'),
        icon: Pencil,
        group: t('music.title'),
        onSelect: () => first && setMetadataTracks([first]),
      },
      'music.target.send-to-agent': {
        label: t('music.shellSendToAgent'),
        icon: Send,
        group: t('music.title'),
        separatorBefore: true,
        onSelect: () => {
          if (!first) return;
          const context = musicContextBody({
            title: first.title,
            artist: first.artist,
            album: first.album ?? undefined,
            queue: tracks,
            contextLabel: target.label,
          });
          getMusicHost().sendToComposer({
            label: context.label,
            targetType: musicContextType(target.kind),
            body: context.body,
          });
        },
      },
      'music.target.remove': {
        label: t('music.removeTrack'),
        icon: Trash2,
        group: t('music.title'),
        destructive: true,
        separatorBefore: true,
        onSelect: () => {
          if (first) remove.mutate({ id: first.id }, { onSuccess: () => void invalidateLibrary() });
        },
      },
    };
    return musicTargetActionIds(target)
      .filter((id) => handlers[id])
      .map((id) => ({ id, label: id, ...handlers[id] }));
  };
  useToolbarFocus(
    focusedTarget && targetTracks(focusedTarget).length > 0
      ? {
          panelId: 'music',
          key: musicTargetKey(focusedTarget),
          type: musicContextType(focusedTarget.kind),
          label: focusedTarget.label,
          actions: targetActions(focusedTarget),
        }
      : null,
  );
  useContextActions(['music-track', 'music-album', 'music-artist', 'music-playlist'], (target) => {
    const kind = target.type.replace('music-', '') as MusicTargetKind;
    const parsed = musicTargetFromPayload(kind, target.payload);
    if (!parsed || targetTracks(parsed).length === 0) return null;
    return targetActions(parsed);
  });
  useEffect(
    () =>
      registerMusicPlaybackHandler((request) => {
        setPendingPlayback(request);
        fireAndForget('invalidate music library queries', invalidateLibrary());
      }),
    [invalidateLibrary, setPendingPlayback],
  );
  // An Effect Event: playContext/queueItemFor read the current
  // queue/library, but only a new request or library load triggers
  // playback — their identity changing must not replay it.
  const playPendingPlayback = useEffectEvent(() => {
    if (!pendingPlayback) return;
    const tracks = pendingPlayback.trackIds
      .map((id) => libraryById.get(id))
      .filter((track): track is NonNullable<typeof track> => Boolean(track));
    if (tracks.length === 0) return;
    setPendingPlayback(null);
    playContext(tracks.map(queueItemFor), 0, pendingPlayback.label);
  });
  useEffect(() => {
    void [pendingPlayback, libraryById]; // trigger only: event reads latest values
    playPendingPlayback();
  }, [pendingPlayback, libraryById]);

  // Close the audio graph on unmount, deferred one tick: a StrictMode
  // mount-unmount-remount re-runs this effect before the timer fires
  // and cancels the close, so the remount keeps its live context (the
  // media element's source node is bound to it for life — closing
  // would silence playback and make resume() reject as closed). A
  // real unmount closes and clears the ref so nothing resumes it.
  const pendingGraphCloseRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (pendingGraphCloseRef.current) {
      clearTimeout(pendingGraphCloseRef.current);
      pendingGraphCloseRef.current = null;
    }
    return () => {
      const graph = graphRef.current;
      if (!graph) return;
      pendingGraphCloseRef.current = setTimeout(() => {
        pendingGraphCloseRef.current = null;
        if (graphRef.current === graph) graphRef.current = null;
        if (graph.ctx.state !== 'closed')
          void graph.ctx.close().catch((error) => {
            ignoreCaughtError(
              'close music audio graph',
              error,
              'teardown proceeds whether the context already closed',
            );
            return undefined;
          });
      }, 0);
    };
  }, [graphRef]);

  // Lock-screen / OS media controls (Media Session API).
  useEffect(() => {
    if (!nowPlaying || !('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: nowPlaying.title,
      artist: nowPlaying.artist,
      album: nowPlaying.album ?? '',
      artwork: nowPlaying.artworkUrl ? [{ src: nowPlaying.artworkUrl }] : [],
    });
    navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
    navigator.mediaSession.setActionHandler('play', () => void audioRef.current?.play());
    navigator.mediaSession.setActionHandler('pause', () => audioRef.current?.pause());
    navigator.mediaSession.setActionHandler('previoustrack', () => stepQueue(-1));
    navigator.mediaSession.setActionHandler('nexttrack', () => stepQueue(1));
    navigator.mediaSession.setActionHandler('seekto', (details) => {
      if (audioRef.current && details.seekTime != null) {
        audioRef.current.currentTime = details.seekTime;
      }
    });
  }, [nowPlaying, playing, stepQueue, audioRef.current?.play, audioRef.current]);
  const importFiles = async (files: FileList | null) => {
    if (!files) return;
    for (const file of [...files]) {
      const title = file.name.replace(/\.[^.]+$/, '');
      if (residency === 'client') {
        await registerClient.mutateAsync({
          title,
          artist: '',
          album: '',
          relPath: file.name,
          sizeBytes: file.size,
        });
        play({ title, artist: 'This device', url: URL.createObjectURL(file) });
      } else {
        const buffer = await file.arrayBuffer();
        let binary = '';
        const bytes = new Uint8Array(buffer);
        for (let i = 0; i < bytes.length; i += 32768) {
          binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
        }
        const imported = await upload.mutateAsync({
          filename: file.name,
          base64: btoa(binary),
        });
        // music.autoTag: fetch + apply metadata for a confident
        // MusicBrainz match right after import; failures never block it.
        if (resolveMusicSettings(getSettingsValues()).autoTag) {
          try {
            const { candidates } = await trpcClient.music.autoTagCandidates.query({
              id: imported.trackId,
            });
            const best = pickAutoTagCandidate(candidates);
            if (best) {
              await trpcClient.music.applyAutoTag.mutate({
                id: imported.trackId,
                recordingId: best.recordingId,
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
              });
            }
          } catch {
            // Auto-tag is best-effort; the import already succeeded.
          }
        }
      }
    }
    await invalidateLibrary();
    toast.add({ type: 'success', title: 'Imported to library' });
  };

  const downloadExport = (filename: string, content: string) => {
    const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const activePlaylist =
    typeof view === 'number' ? playlists.data?.find((p) => p.id === view) : undefined;
  const activePlaylistIds = Array.isArray(activePlaylist?.trackIds)
    ? (activePlaylist.trackIds as number[])
    : [];
  const activePlaylistTracks = activePlaylistIds
    .map((id) => libraryById.get(id))
    .filter((track): track is NonNullable<typeof track> => Boolean(track));

  return {
    transferPlayback,
    musicDevices,
    transferTo,
    runShellCommand,
    shellHandlerRef,
    musicCommandBindings,
    targetTracks,
    targetActions,
    importFiles,
    downloadExport,
    activePlaylist,
    activePlaylistIds,
    activePlaylistTracks,
  };
}
