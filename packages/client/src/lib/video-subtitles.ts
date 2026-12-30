/**
 * Video slice 10 (parity §7 Subtitles & Captions): pure subtitle logic.
 * Format parsing/serialising (SRT, WebVTT, ASS/SSA, MicroDVD/SubViewer
 * SUB, SBV, TTML, MPL2), legacy-encoding detection, auto-load filename
 * matching, track preference selection (language/forced/SDH), text
 * styling preferences, cue editor operations and OpenSubtitles-class
 * provider hash + result ranking. Server I/O lives in
 * packages/server/src/video-subtitles.ts; rendering in the Video panel.
 */

export type { Cue } from './video-more';
export { captionStatus } from './video-subtitles/caption-status';
/** Split into declaration parts under ./video-subtitles/ so no single file is a god-file. */
export { chooseSubtitleTrack } from './video-subtitles/choose-subtitle-track';
export { cuesToAss } from './video-subtitles/cues-to-ass';
export { cuesToFormat } from './video-subtitles/cues-to-format';
export { cuesToSrt } from './video-subtitles/cues-to-srt';
export { cuesToVtt } from './video-subtitles/cues-to-vtt';
export { decodeSubtitleBytes } from './video-subtitles/decode-subtitle-bytes';
export { detectSubtitleCharset } from './video-subtitles/detect-subtitle-charset';
export { detectSubtitleFormat } from './video-subtitles/detect-subtitle-format';
export { editCue } from './video-subtitles/edit-cue';
export { isSdhTrack } from './video-subtitles/is-sdh-track';
export { isSubtitleFileName } from './video-subtitles/is-subtitle-file-name';
export { mergeCues } from './video-subtitles/merge-cues';
export { mergeProviderCredentials } from './video-subtitles/merge-provider-credentials';
export { normalizeLanguage } from './video-subtitles/normalize-language';
export { normalizeSubtitleStyle } from './video-subtitles/normalize-subtitle-style';
export { openSubtitlesHash } from './video-subtitles/open-subtitles-hash';
export { parseSubtitleText } from './video-subtitles/parse-subtitle-text';
export type {
  SubtitlePreferences,
  SubtitleStyle,
} from './video-subtitles/part-01';
export {
  DEFAULT_SUBTITLE_PREFERENCES,
  DEFAULT_SUBTITLE_STYLE,
  SUBTITLE_CHARSETS,
} from './video-subtitles/part-01';
export type {
  ProviderCredentials,
  ProviderSubtitleResult,
} from './video-subtitles/part-02';
export { providerConfigStatus } from './video-subtitles/provider-config-status';
export { rankAutoLoadCandidates } from './video-subtitles/rank-auto-load-candidates';
export { rankProviderResults } from './video-subtitles/rank-provider-results';
export { resolveProviderCredentials } from './video-subtitles/resolve-provider-credentials';
export { shiftCues } from './video-subtitles/shift-cues';
export { splitCue } from './video-subtitles/split-cue';
export { subtitleCueCss } from './video-subtitles/subtitle-cue-css';
export { subtitleDirection } from './video-subtitles/subtitle-direction';
export { validateCues } from './video-subtitles/validate-cues';
