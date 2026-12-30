import { diffVideoPreferences } from './diff-video-preferences';
import { normalizeVideoPreferences } from './normalize-video-preferences';
import { parseLanguageOrder } from './parse-language-order';
import type { VideoPreferenceValues } from './video-preference-catalogue';

/** Derived values other slices consume, resolved once from preferences. */
export function deriveVideoPreferenceEffects(values: VideoPreferenceValues) {
  const prefs = normalizeVideoPreferences(values);
  const maxHeight = prefs['video.maxHeightDefault'];
  const normalisation = prefs['video.normalisationDefault'];
  return {
    osdEnabled: prefs['video.osdEnabled'] === true,
    volumeStepPercent: prefs['video.volumeStep'] as number,
    snapshotFormat: prefs['video.snapshotFormat'] as 'jpeg' | 'png',
    snapshotDirectory: prefs['video.snapshotDirectory'] as string,
    snapshotPattern: prefs['video.snapshotPattern'] as string,
    snapshotWithSubtitles: prefs['video.snapshotWithSubtitles'] === true,
    snapshotResolution: prefs['video.snapshotResolution'] as 'original' | 'display',
    recordingDirectory: prefs['video.recordingDirectory'] as string,
    recordingPattern: prefs['video.recordingPattern'] as string,
    cacheNetworkMs: prefs['video.cacheNetworkMs'] as number,
    cacheFileMs: prefs['video.cacheFileMs'] as number,
    maxHeight: maxHeight === 'auto' ? null : Number(maxHeight),
    normalisationTargetLufs: normalisation === 'off' ? null : Number(normalisation),
    audioLanguageOrder: parseLanguageOrder(prefs['video.audioLanguageOrder'] as string),
    subtitleLanguageOrder: parseLanguageOrder(prefs['video.subtitleLanguageOrder'] as string),
    loopDefault: prefs['video.loopDefault'] as 'off' | 'all' | 'one',
    shuffleDefault: prefs['video.shuffleDefault'] === true,
    doubleClick: prefs['video.doubleClick'] as 'fullscreen' | 'play-pause' | 'none',
    mouseWheel: prefs['video.mouseWheel'] as 'seek' | 'volume' | 'none',
    wheelStepSec: prefs['video.wheelStepSec'] as number,
    osdPosition: prefs['video.osdPosition'] as 'bottom' | 'top' | 'centre',
    rememberPosition: prefs['video.rememberPosition'] === true,
    fullscreenDefault: prefs['video.fullscreenDefault'] === true,
    windowDecorations: prefs['video.windowDecorations'] === true,
    deinterlaceDefault: prefs['video.deinterlaceDefault'] as string,
    resampleQuality: prefs['video.resampleQuality'] as 'low' | 'medium' | 'high',
    subtitleAutoLoad: prefs['video.subtitleAutoLoad'] === true,
    subtitleEncoding: prefs['video.subtitleEncoding'] as string,
    subtitleFontSizePercent: prefs['video.subtitleFontSize'] as number,
    subtitlePositionPercent: prefs['video.subtitlePosition'] as number,
    subtitleEffect: prefs['video.subtitleEffect'] as 'none' | 'outline' | 'shadow' | 'box',
    defaultDirectory: prefs['video.defaultDirectory'] as string,
    networkProxy: prefs['video.networkProxy'] as string,
    streamMuxer: prefs['video.streamMuxer'] as 'hls' | 'mp4' | 'mkv' | 'webm',
    streamTtl: prefs['video.streamTtl'] as number,
    sapAnnounce: prefs['video.sapAnnounce'] === true,
    continuePlayback: prefs['video.continuePlayback'] as 'never' | 'ask' | 'always',
    skipWatchedDefault: prefs['video.skipWatchedDefault'] === true,
    rememberRecent: prefs['video.rememberRecent'] === true,
    playlistInSidebar: prefs['video.playlistInSidebar'] === true,
    miniPlayerOnHide: prefs['video.miniPlayerOnHide'] === true,
    backgroundPlayback: prefs['video.backgroundPlayback'] === true,
    eqPresetDefault: prefs['video.eqPresetDefault'] as string,
    metadataFetch: prefs['video.metadataFetch'] as 'auto' | 'manual' | 'never',
    changedCount: diffVideoPreferences(prefs).length,
  };
}
