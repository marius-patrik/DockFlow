import { acoustidProcedures } from './music/acoustid-procedures';
import { musicAcquisitionProcedures } from './music/acquisition-procedures';
import { musicCatalogueProcedures } from './music/catalogue-procedures';
import { musicHistoryProcedures } from './music/history-procedures';
import { musicLibraryProcedures } from './music/library-procedures';
import { musicMetadataDepthProcedures } from './music/metadata-depth-procedures';
import { musicPlaylistProcedures } from './music/playlist-procedures';
import { musicQueueProcedures } from './music/queue-procedures';
import { musicStatisticsProcedures } from './music/statistics-procedures';
import { musicAccessibilityProcedures } from './music-accessibility';
import { musicAnalysisProcedures } from './music-analysis';
import { musicAutomationProcedures } from './music-automation';
import { musicAutomixProcedures } from './music-automix';
import { musicBrowsingDepthProcedures } from './music-browsing-depth';
import { musicCatalogueDepthProcedures } from './music-catalogue-depth';
import { musicCreationProcedures } from './music-creation';
import { musicDeviceProcedures } from './music-devices';
import { musicDiscoveryProcedures } from './music-discovery';
import { musicDynamicMixProcedures } from './music-dynamic-mixes';
import { musicEnrichmentProcedures } from './music-enrichment';
import { musicFormatProcedures } from './music-formats';
import { musicLibraryHealthProcedures } from './music-library-health';
import { musicLibrarySourceProcedures } from './music-library-sources';
import { musicLyricsDepthProcedures } from './music-lyrics-depth';
import { musicOfflineProcedures } from './music-offline';
import { musicPerformanceProcedures } from './music-performance';
import { musicPlaybackProcedures } from './music-playback';
import { musicPlaylistDepthProcedures } from './music-playlist-depth';
import { musicPlaylistIoProcedures } from './music-playlist-io';
import { musicPodcastProcedures } from './music-podcast';
import { musicPodcastDepthProcedures } from './music-podcast-depth';
import { musicPrivacyProcedures } from './music-privacy';
import { musicQueueDepthProcedures } from './music-queue-depth';
import { musicRadioProcedures } from './music-radio';
import { musicRadioDepthProcedures } from './music-radio-depth';
import { musicRemoteSourceProcedures } from './music-remote-sources';
import { musicResidencyProcedures } from './music-residency';
import { musicResidencyDepthProcedures } from './music-residency-depth';
import { musicSettingsDepthProcedures } from './music-settings-depth';
import { musicSocialProcedures } from './music-social';
import { t } from './procedure';

export { handleMusicArtwork } from './music/handle-music-artwork';
export { handleMusicStream } from './music/handle-music-stream';

/**
 * Music slice 1 (.agents/requirements/music-app.md): catalogue search
 * (MusicBrainz/Deezer/iTunes), LRCLIB lyrics, library with client-device
 * or server-DB residency, WebAudio playback client-side, acquisition
 * pipeline (magnet via aria2, YouTube via yt-dlp, free-provider/HTTP
 * direct) into the content-addressed object store. Every procedure is
 * auto-projected as an MCP tool (ADR-0028).
 *
 * This file only composes the router: procedure groups live in
 * `packages/server/src/music/*-procedures.ts` (and the flat `music-*.ts`
 * slice modules), one function per file for the shared helpers.
 */
export const musicRouter = t.router({
  ...musicAccessibilityProcedures,
  ...musicAutomationProcedures,
  ...musicRadioProcedures,
  ...musicRadioDepthProcedures,
  ...musicRemoteSourceProcedures,
  ...musicResidencyProcedures,
  ...musicResidencyDepthProcedures,
  ...musicPodcastProcedures,
  ...musicPodcastDepthProcedures,
  ...musicAnalysisProcedures,
  ...musicAutomixProcedures,
  ...musicCreationProcedures,
  ...musicPlaylistIoProcedures,
  ...musicPlaylistDepthProcedures,
  ...musicDiscoveryProcedures,
  ...musicDynamicMixProcedures,
  ...musicEnrichmentProcedures,
  ...musicSocialProcedures,
  ...musicDeviceProcedures,
  ...musicOfflineProcedures,
  ...musicPerformanceProcedures,
  ...musicPrivacyProcedures,
  ...musicSettingsDepthProcedures,
  ...musicFormatProcedures,
  ...musicLibraryHealthProcedures,
  ...musicLibrarySourceProcedures,
  ...musicLyricsDepthProcedures,
  ...musicPlaybackProcedures,
  ...musicCatalogueProcedures,
  ...musicCatalogueDepthProcedures,
  ...musicBrowsingDepthProcedures,
  ...musicLibraryProcedures,
  ...musicMetadataDepthProcedures,
  ...musicPlaylistProcedures,
  ...musicQueueProcedures,
  ...musicQueueDepthProcedures,
  ...musicHistoryProcedures,
  ...musicStatisticsProcedures,
  ...musicAcquisitionProcedures,
  ...acoustidProcedures,
});
