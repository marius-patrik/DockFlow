/** Video panel view (split from ../VideoPanel.tsx). */

import { FolderOpen, Link2 } from 'lucide-react';
import { PanelEmpty } from '@/components/panel-empty';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { VideoAudioSection, VideoAudioVisualisation } from '@/components/video/VideoAudioSection';
import { VideoDisplaySection } from '@/components/video/VideoDisplaySection';
import { VideoLibrarySidebar } from '@/components/video/VideoLibrarySidebar';
import { VideoOpenSection } from '@/components/video/VideoOpenSection';
import { VideoPlaylistSection } from '@/components/video/VideoPlaylistSection';
import { VideoSnapshotSection } from '@/components/video/VideoSnapshotSection';
import { VideoSubtitlesSection } from '@/components/video/VideoSubtitlesSection';
import { VideoTransport } from '@/components/video/VideoTransport';
import { abLoopAction } from '@/lib/ab-loop-action';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { clampDelayMs } from '@/lib/clamp-delay-ms';
import { cycleAbLoop } from '@/lib/cycle-ab-loop';
import { displayStyle } from '@/lib/display-style';
import { fadeInFactor } from '@/lib/fade-in-factor';
import { fadeOutFactor } from '@/lib/fade-out-factor';
import { formatVideoStatus } from '@/lib/format-video-status';
import { getSettingsValues } from '@/lib/get-settings-values';
import { liveAdjustmentCssFilter } from '@/lib/live-adjustment-css-filter';
import { nextQueueIndex } from '@/lib/next-queue-index';
import { nextTimeDisplayMode } from '@/lib/next-time-display-mode';
import { normalizeBufferedRanges } from '@/lib/normalize-buffered-ranges';
import { osdVisible } from '@/lib/osd-visible';
import { resolveAccessibility } from '@/lib/resolve-accessibility';
import { resolveAudioPrefs } from '@/lib/resolve-audio-prefs';
import { resolveViewMode } from '@/lib/resolve-view-mode';
import {
  deriveVideoPreferenceEffects,
  videoPreferencesFromSettings,
} from '@/lib/video-preferences';
import { subtitleDirection } from '@/lib/video-subtitles';
import { clientCapabilities } from './shared';
import type { VideoPanelContext } from './use-video-panel';

export function VideoPanelView({ ctx }: { ctx: VideoPanelContext }) {
  const {
    t,
    videoRef,
    containerRef,
    initialEffects,
    path,
    setPath,
    currentPath,
    url,
    setUrl,
    opened,
    playing,
    setPlaying,
    position,
    setPosition,
    duration,
    setDuration,
    ambient,
    setAmbient,
    theatre,
    setTheatre,
    ambientColour,
    subtitleIndex,
    secondarySubtitleIndex,
    externalLabel,
    setExternalLabel,
    subtitleStyle,
    subtitlePrefs,
    error,
    options,
    storyboard,
    queue,
    setQueue,
    queueIndex,
    setQueueIndex,
    loop,
    setLoop,
    shuffle,
    skipWatched,
    setSkipWatched,
    openWith,
    externalVttUrl,
    setExternalVttUrl,
    recent,
    displayPrefs,
    setDisplayPrefs,
    windowPrefs,
    nativeAspect,
    setNativeAspect,
    audioPrefs,
    setAudioPrefs,
    audioPrefsRef,
    audioClientPrefs,
    audioClientPrefsRef,
    fadeInStartRef,
    preloadedRef,
    volume,
    muted,
    rate,
    abLoop,
    setAbLoop,
    timeMode,
    setTimeMode,
    buffering,
    setBuffering,
    buffered,
    setBuffered,
    osd,
    subtitleDelayMs,
    setSubtitleDelayMs,
    subtitleFps,
    setSubtitleFps,
    videoHidden,
    setVideoHidden,
    playbackSettings,
    updatePlaybackSettings,
    retryAttemptRef,
    showOsd,
    saveFilePrefs,
    applySubtitleSync,
    seekTo,
    jump,
    applyRate,
    applyVolume,
    frameStep,
    chapterStep,
    goTo,
    handleEnded,
    toggle,
    openMutation,
    snapshotMutation,
    frameExtractionMutation,
    lastSnapshot,
    snapshotFrames,
    watchStateMutation,
    updateRecent,
    scheduleRetry,
    openPath,
    openNetworkUrl,
    openUrl,
    playQueueItem,
    playTargets,
    enqueueTargets,
    playNextTargets,
    toggleShuffle,
    playNext,
    playPrevious,
    handlePastedText,
    selectSubtitle,
    touchHandlers,
    selectSecondarySubtitle,
    reopen,
    takeSnapshot,
    copyFrame,
    extractFrames,
    updateSubtitleStyle,
    updateSubtitlePrefs,
    updateDisplay,
    applyEffects,
    applyAudio,
    updateAudioClientPrefs,
    runRemoteCommand,
    viewModeSetting,
    statusReadoutSetting,
    reducedMotionSetting,
    highContrastSetting,
    colourBlindSafeSetting,
    doubleClickSetting,
    playlistInSidebar,
    canVisualise,
    isFullscreen,
    controlsVisible,
    touchBrightness,
    onMouseMoveControls,
    toggleFullscreen,
    updateWindowPrefs,
  } = ctx;

  return (
    // Application region: panel-wide drop/paste target; the keyboard
    // path is the Open section and the video hotkey catalogue.
    <div
      ref={containerRef}
      role="application"
      aria-label={t('video.title', { defaultValue: 'Video' })}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        const text =
          event.dataTransfer.getData('text/uri-list') || event.dataTransfer.getData('text/plain');
        if (text) {
          handlePastedText(
            text.split(/\r?\n/).find((line) => line && !line.startsWith('#')) ?? text,
          );
          return;
        }
        const names = [...event.dataTransfer.files].map((file) => file.name);
        if (names.length > 0)
          toast.add({
            title: `Dropped ${names.length} file(s) from outside the workspace — open them from the workspace browser so the server can read them.`,
          });
      }}
      onPaste={(event) => {
        const target = event.target as HTMLElement;
        if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
        const text = event.clipboardData.getData('text/plain');
        if (text) handlePastedText(text);
      }}
      className={`flex h-full min-w-0 overflow-hidden bg-background text-foreground ${resolveAccessibility({ reducedMotion: reducedMotionSetting, highContrast: highContrastSetting, colourBlindSafe: colourBlindSafeSetting }, typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches).classes.join(' ')} ${highContrastSetting ? 'contrast-more' : ''} ${reducedMotionSetting === 'on' ? '' : 'transition-colors duration-700'}`}
      style={{
        cursor: isFullscreen && windowPrefs.cursorAutoHide && !controlsVisible ? 'none' : undefined,
      }}
      onMouseMove={onMouseMoveControls}
    >
      {theatre ||
      windowPrefs.miniPlayer ||
      windowPrefs.minimal ||
      !initialEffects.windowDecorations ||
      resolveViewMode(viewModeSetting, isFullscreen).showSidebar === false ? null : (
        <VideoLibrarySidebar
          statusLine={{
            codec: opened?.pipeline ?? null,
            bufferedSec: buffered.length
              ? Math.max(...buffered.map((range) => range.endSec - position))
              : null,
            rate,
            buffering,
          }}
          currentPath={currentPath}
          currentTitle={opened?.title ?? ''}
          onApplyFilter={(chain) =>
            applyEffects(
              { ...options.effects, customChain: chain },
              options.adjustments,
              options.deinterlace,
            )
          }
          onRemoteCommand={runRemoteCommand}
          positionSec={position}
          onPlay={(itemPath, resumeSec) => void openPath(options, resumeSec, itemPath)}
          onSeek={(sec) => {
            if (videoRef.current) videoRef.current.currentTime = sec;
          }}
          onPlayUrl={(target) => void openNetworkUrl(target)}
          ambient={ambient}
          theatre={theatre}
          onToggleAmbient={() => setAmbient((value) => !value)}
          onToggleTheatre={() => setTheatre((value) => !value)}
          openSection={
            <VideoOpenSection
              queue={queue}
              queueIndex={queueIndex}
              loop={loop}
              recent={recent}
              onPlayTargets={(targets, withOptions) => void playTargets(targets, withOptions)}
              onEnqueueTargets={(targets) => void enqueueTargets(targets)}
              onPlayQueueIndex={(index) => playQueueItem(queue, index)}
              onNext={playNext}
              onPrevious={playPrevious}
              onLoopChange={setLoop}
              onRecentChange={updateRecent}
              onPlayRecent={(item) =>
                item.kind === 'url'
                  ? void openNetworkUrl(item.target)
                  : fireAndForget('play video targets', playTargets([item.target], openWith))
              }
            />
          }
          playlistSection={
            !playlistInSidebar ? undefined : (
              <VideoPlaylistSection
                queue={queue}
                queueIndex={queueIndex}
                loop={loop}
                shuffle={shuffle}
                skipWatched={skipWatched}
                chapters={opened?.chapters ?? []}
                currentPath={currentPath}
                positionSec={position}
                onQueueChange={(nextQueue, nextIndex) => {
                  setQueue(nextQueue);
                  setQueueIndex(nextIndex);
                }}
                onPlayQueueIndex={(index) => playQueueItem(queue, index)}
                onLoopChange={setLoop}
                onShuffleChange={toggleShuffle}
                onSkipWatchedChange={(skip) => {
                  setSkipWatched(skip);
                  writeScopedMirror('dockflow.video.skipWatched', skip ? '1' : '0');
                }}
                onSeek={(sec) => {
                  if (videoRef.current) videoRef.current.currentTime = sec;
                }}
                onPlayTargets={(targets) => void playTargets(targets, openWith)}
                onEnqueueTargets={(targets) => void enqueueTargets(targets)}
                onPlayNextTargets={(targets) => void playNextTargets(targets)}
              />
            )
          }
          displaySection={
            <VideoDisplaySection
              display={options.display}
              effects={options.effects}
              adjustments={options.adjustments}
              deinterlace={options.deinterlace}
              scope={displayPrefs.scope}
              windowPrefs={windowPrefs}
              onDisplay={updateDisplay}
              onApplyEffects={applyEffects}
              onScope={(scope) =>
                setDisplayPrefs((prior) => {
                  const next = { ...prior, scope };
                  writeScopedMirror('dockflow.video.displayPrefs', JSON.stringify(next));
                  return next;
                })
              }
              onWindowPrefs={updateWindowPrefs}
              onFullscreen={toggleFullscreen}
              onPip={() =>
                fireAndForget(
                  'request picture-in-picture',
                  videoRef.current && videoRef.current.readyState >= 1
                    ? videoRef.current.requestPictureInPicture()
                    : undefined,
                )
              }
            />
          }
          audioSection={
            <VideoAudioSection
              audio={options.audio}
              scope={audioPrefs.scope}
              currentPath={currentPath}
              videoRef={videoRef}
              clientPrefs={audioClientPrefs}
              canVisualise={canVisualise}
              onScope={(scope) =>
                setAudioPrefs((prior) => {
                  const next = { ...prior, scope };
                  writeScopedMirror('dockflow.video.audioPrefs', JSON.stringify(next));
                  return next;
                })
              }
              onApply={applyAudio}
              onClientPrefs={updateAudioClientPrefs}
            />
          }
          snapshotSection={
            <VideoSnapshotSection
              disabled={!opened}
              busy={snapshotMutation.isPending || frameExtractionMutation.isPending}
              lastSnapshot={lastSnapshot}
              frames={snapshotFrames}
              onTake={(input) => void takeSnapshot(input)}
              onCopyFrame={(input) => void copyFrame(input)}
              onExtract={(input) => void extractFrames(input)}
            />
          }
          subtitlesSection={
            <VideoSubtitlesSection
              currentPath={currentPath}
              tracks={opened?.subtitles ?? []}
              subtitleIndex={subtitleIndex}
              secondaryIndex={secondarySubtitleIndex}
              onSelect={(track) => void selectSubtitle(track)}
              onSelectSecondary={(track) => void selectSecondarySubtitle(track)}
              onExternalVtt={(vtt, label) => {
                setExternalLabel(label);
                setExternalVttUrl(URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' })));
              }}
              style={subtitleStyle}
              onStyle={updateSubtitleStyle}
              prefs={subtitlePrefs}
              onPrefs={updateSubtitlePrefs}
            />
          }
        />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <div
          className="relative min-h-0 min-w-0 flex-1 bg-black"
          style={ambient && ambientColour ? { backgroundColor: ambientColour } : undefined}
        >
          <video
            ref={videoRef}
            data-dockflow-video="true"
            dir={subtitleDirection(
              opened?.subtitles.find((entry) => entry.index === subtitleIndex)?.language,
            )}
            className={videoHidden ? 'h-full w-full opacity-0' : 'h-full w-full'}
            style={{
              ...displayStyle(options.display, nativeAspect),
              filter:
                [
                  liveAdjustmentCssFilter(options.adjustments),
                  touchBrightness !== 1 ? `brightness(${touchBrightness})` : undefined,
                ]
                  .filter(Boolean)
                  .join(' ') || undefined,
            }}
            onClick={toggle}
            onDoubleClick={() => {
              if (doubleClickSetting === 'play-pause') toggle();
              else if (doubleClickSetting !== 'none') toggleFullscreen();
            }}
            {...touchHandlers}
            onEnded={handleEnded}
            onWaiting={() => setBuffering(true)}
            onCanPlay={() => setBuffering(false)}
            onError={() => {
              if (opened) scheduleRetry();
            }}
            onProgress={(event) => {
              const ranges: Array<[number, number]> = [];
              for (let i = 0; i < event.currentTarget.buffered.length; i++)
                ranges.push([
                  event.currentTarget.buffered.start(i),
                  event.currentTarget.buffered.end(i),
                ]);
              setBuffered(normalizeBufferedRanges(ranges, event.currentTarget.duration || 0));
            }}
            onWheel={(event) => {
              if (!opened) return;
              const effects = deriveVideoPreferenceEffects(
                videoPreferencesFromSettings(getSettingsValues()),
              );
              if (effects.mouseWheel === 'seek') {
                jump(event.deltaY > 0 ? -effects.wheelStepSec : effects.wheelStepSec);
              } else if (effects.mouseWheel === 'volume' && videoRef.current) {
                const step = effects.volumeStepPercent / 100;
                videoRef.current.volume = Math.min(
                  1,
                  Math.max(0, videoRef.current.volume + (event.deltaY > 0 ? -step : step)),
                );
              }
            }}
            onPlay={() => {
              setPlaying(true);
              setBuffering(false);
              retryAttemptRef.current = 0;
            }}
            onPause={() => setPlaying(false)}
            onTimeUpdate={(event) => {
              const now = event.currentTarget.currentTime;
              setPosition(now);
              // Slice 12: queue crossfade fades + gapless preload of
              // the next item's server session (segments warm early).
              const clientPrefs = audioClientPrefsRef.current;
              const mediaDuration = event.currentTarget.duration || 0;
              const nextIndex = nextQueueIndex(queue, queueIndex, loop);
              const nextItem = nextIndex !== null ? queue[nextIndex] : undefined;
              if (
                clientPrefs.gaplessPreload &&
                nextItem?.kind === 'file' &&
                mediaDuration > 0 &&
                mediaDuration - now < 30 &&
                preloadedRef.current !== `${nextIndex}:${nextItem.target}`
              ) {
                preloadedRef.current = `${nextIndex}:${nextItem.target}`;
                openMutation.mutate({
                  path: nextItem.target,
                  capabilities: clientCapabilities(),
                  options: {
                    ...options,
                    audio: resolveAudioPrefs(audioPrefsRef.current, nextItem.target),
                  },
                });
              }
              if (clientPrefs.crossfadeSec > 0) {
                let factor = 1;
                if (fadeInStartRef.current !== null) {
                  factor = fadeInFactor(
                    (Date.now() - fadeInStartRef.current) / 1000,
                    clientPrefs.crossfadeSec,
                  );
                  if (factor >= 1) fadeInStartRef.current = null;
                } else if (nextItem && mediaDuration > 0) {
                  factor = fadeOutFactor(mediaDuration - now, clientPrefs.crossfadeSec);
                }
                event.currentTarget.volume = (muted ? 0 : volume) * factor;
              }
              const ab = abLoopAction(abLoop, now);
              if (ab.kind === 'seek-a' && abLoop.aSec !== null) {
                event.currentTarget.currentTime = abLoop.aSec;
                setAbLoop(ab.loop);
              } else if (ab.kind === 'finished') setAbLoop(ab.loop);
              if (openWith.endSec !== null && now >= openWith.endSec) {
                event.currentTarget.pause();
                playNext();
              }
              if (
                currentPath &&
                initialEffects.rememberPosition &&
                Math.floor(now) % 10 === 0 &&
                Math.abs(now - Math.floor(now)) < 0.3
              )
                watchStateMutation.mutate({
                  path: currentPath,
                  positionSec: now,
                  durationSec: event.currentTarget.duration || null,
                  started: false,
                });
            }}
            onLoadedMetadata={(event) => {
              setDuration(event.currentTarget.duration);
              if (event.currentTarget.videoHeight > 0)
                setNativeAspect(event.currentTarget.videoWidth / event.currentTarget.videoHeight);
            }}
            onDurationChange={(event) => setDuration(event.currentTarget.duration)}
            playsInline
          >
            {externalVttUrl ? (
              <track
                kind="captions"
                src={externalVttUrl}
                srcLang="und"
                label={externalLabel}
                default
              />
            ) : null}
            {(opened?.subtitles ?? [])
              .filter((track) => !track.ass)
              .map((track) => (
                <track
                  key={track.index}
                  data-index={track.index}
                  kind="captions"
                  src={track.vttUrl}
                  srcLang={track.language ?? 'und'}
                  label={track.title ?? track.codec}
                  onLoad={() =>
                    applySubtitleSync(subtitleDelayMs, subtitleFps.from, subtitleFps.to)
                  }
                />
              ))}
          </video>
          {osdVisible(osd, Date.now()) && osd ? (
            <div
              className={`pointer-events-none absolute start-4 z-10 rounded bg-black/70 px-3 py-1.5 text-sm text-white ${
                initialEffects.osdPosition === 'bottom'
                  ? 'bottom-16'
                  : initialEffects.osdPosition === 'centre'
                    ? 'top-1/2 -translate-y-1/2'
                    : 'top-4'
              }`}
            >
              {osd.text}
            </div>
          ) : null}
          {videoHidden && opened ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-background text-center">
              <div>
                <p className="text-lg font-medium">{opened.title}</p>
                <p className="text-sm text-muted-foreground">Audio only</p>
              </div>
            </div>
          ) : null}
          {opened &&
          audioClientPrefs.visualisation !== 'off' &&
          (audioClientPrefs.visualisation === 'cover' || canVisualise) ? (
            <VideoAudioVisualisation
              videoRef={videoRef}
              mode={audioClientPrefs.visualisation}
              title={opened.title}
              artist={opened.tags.artist ?? opened.tags.ARTIST ?? null}
              album={opened.tags.album ?? opened.tags.ALBUM ?? null}
              outputDeviceId={audioClientPrefs.outputDeviceId}
            />
          ) : null}
          {buffering && opened ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="rounded bg-black/70 px-3 py-1.5 text-sm text-white">Buffering…</span>
            </div>
          ) : null}
          {theatre || windowPrefs.miniPlayer || windowPrefs.minimal ? (
            <Button
              size="sm"
              variant="outline"
              className="absolute end-3 top-3 z-10"
              onClick={() => {
                setTheatre(false);
                updateWindowPrefs({ ...windowPrefs, miniPlayer: false, minimal: false });
              }}
            >
              Exit {theatre ? 'theatre' : windowPrefs.minimal ? 'minimal' : 'mini-player'}
            </Button>
          ) : null}
          {!opened ? (
            <div className="absolute inset-0 bg-background">
              <PanelEmpty
                kind="nothing-yet"
                title={t('video.title', { defaultValue: 'Video' })}
                description="Open a workspace video file or a stream URL. The server probes it and picks direct, remux or transcode playback."
              >
                <div className="flex w-full max-w-xl flex-col gap-2">
                  <div className="flex gap-2">
                    <Input
                      value={path}
                      onChange={(event) => setPath(event.target.value)}
                      onKeyDown={(event) => event.key === 'Enter' && void openPath()}
                      placeholder="Workspace path, e.g. media/movie.mkv"
                      aria-label="Workspace video path"
                    />
                    <Button onClick={() => void openPath()} disabled={openMutation.isPending}>
                      <FolderOpen /> Open
                    </Button>
                  </div>
                  <div className="flex gap-2">
                    <Input
                      value={url}
                      onChange={(event) => setUrl(event.target.value)}
                      onKeyDown={(event) => event.key === 'Enter' && void openUrl()}
                      placeholder="HLS/DASH, RTSP camera, radio, podcast feed URL"
                      aria-label="Stream URL"
                    />
                    <Button variant="outline" onClick={() => void openUrl()}>
                      <Link2 /> Play URL
                    </Button>
                  </div>
                  {error ? <p className="text-sm text-destructive">{error}</p> : null}
                </div>
              </PanelEmpty>
            </div>
          ) : null}
        </div>
        {opened &&
        !windowPrefs.minimal &&
        (initialEffects.windowDecorations || controlsVisible) &&
        (!isFullscreen || controlsVisible) ? (
          <VideoTransport
            playing={playing}
            position={position}
            duration={duration}
            volume={volume}
            muted={muted}
            buffering={buffering}
            buffered={buffered}
            chapters={opened.chapters}
            storyboard={storyboard}
            title={opened.title}
            pipeline={opened.pipeline}
            rate={rate}
            preservePitch={playbackSettings.preservePitch}
            abLoop={abLoop}
            timeMode={timeMode}
            showMs={playbackSettings.showMs}
            jumps={playbackSettings.jumps}
            endBehaviour={playbackSettings.endBehaviour}
            osdEnabled={playbackSettings.osdEnabled}
            audioDelayMs={options.audioDelayMs}
            subtitleDelayMs={subtitleDelayMs}
            subtitleFpsFrom={subtitleFps.from}
            subtitleFpsTo={subtitleFps.to}
            videoHidden={videoHidden}
            onToggle={toggle}
            onSeek={seekTo}
            onVolume={applyVolume}
            onMute={() => applyVolume(muted ? volume || 0.5 : 0)}
            onJump={jump}
            onFrameStep={frameStep}
            onChapterStep={chapterStep}
            onRate={applyRate}
            onPreservePitch={(value) => {
              updatePlaybackSettings({ preservePitch: value });
              if (videoRef.current) videoRef.current.preservesPitch = value;
            }}
            onAbCycle={() =>
              setAbLoop((prior) => cycleAbLoop(prior, videoRef.current?.currentTime ?? 0))
            }
            onAbRepeats={(repeats) => setAbLoop((prior) => ({ ...prior, repeatsLeft: repeats }))}
            onGoTo={goTo}
            onTimeModeCycle={() => setTimeMode((prior) => nextTimeDisplayMode(prior))}
            onShowMs={(value) => updatePlaybackSettings({ showMs: value })}
            onJumps={(jumps) => updatePlaybackSettings({ jumps })}
            onEndBehaviour={(value) => updatePlaybackSettings({ endBehaviour: value })}
            onOsdEnabled={(value) => updatePlaybackSettings({ osdEnabled: value })}
            onAudioDelay={(ms) => {
              const next = clampDelayMs(ms);
              if (next === options.audioDelayMs) return;
              saveFilePrefs({ audioDelayMs: next });
              showOsd(`Audio delay ${next} ms`);
              reopen({ ...options, audioDelayMs: next });
            }}
            onSubtitleDelay={(ms) => {
              const next = clampDelayMs(ms);
              setSubtitleDelayMs(next);
              saveFilePrefs({ subtitleDelayMs: next });
              applySubtitleSync(next, subtitleFps.from, subtitleFps.to);
            }}
            onSubtitleFps={(from, to) => {
              setSubtitleFps({ from, to });
              saveFilePrefs({ subtitleFpsFrom: from ?? undefined, subtitleFpsTo: to ?? undefined });
              applySubtitleSync(subtitleDelayMs, from, to);
            }}
            onVideoHidden={setVideoHidden}
          />
        ) : null}
        {opened && statusReadoutSetting !== false ? (
          <p role="status" className="bg-background px-3 pb-1 text-xs text-muted-foreground">
            {formatVideoStatus(
              {
                codec: opened.pipeline,
                bufferedSec: buffered.length
                  ? Math.max(...buffered.map((range) => range.endSec - position))
                  : null,
                rate,
                buffering,
              },
              undefined,
            )}
          </p>
        ) : null}
        {error && opened ? (
          <p className="bg-background px-3 pb-2 text-sm text-destructive">{error}</p>
        ) : null}
      </div>
    </div>
  );
}
