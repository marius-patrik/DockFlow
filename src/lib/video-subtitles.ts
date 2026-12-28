/**
 * Video slice 10 (parity §7 Subtitles & Captions): pure subtitle logic.
 * Format parsing/serialising (SRT, WebVTT, ASS/SSA, MicroDVD/SubViewer
 * SUB, SBV, TTML, MPL2), legacy-encoding detection, auto-load filename
 * matching, track preference selection (language/forced/SDH), text
 * styling preferences, cue editor operations and OpenSubtitles-class
 * provider hash + result ranking. Server I/O lives in
 * src/server/video-subtitles.ts; rendering in the Video panel.
 */

export type {
  CueIssue,
  SubtitleCandidate,
  SubtitleCharset,
  SubtitleFormat,
  SubtitlePreferences,
  SubtitleStyle,
  SubtitleTrackInfo,
} from './video-subtitles/part-01';
/** Split into declaration parts under ./video-subtitles/ so no single file is a god-file. */
export {
  chooseSubtitleTrack,
  cuesToAss,
  cuesToFormat,
  cuesToSrt,
  cuesToVtt,
  DEFAULT_SUBTITLE_PREFERENCES,
  DEFAULT_SUBTITLE_STYLE,
  decodeSubtitleBytes,
  detectSubtitleCharset,
  detectSubtitleFormat,
  isSdhTrack,
  isSubtitleFileName,
  normalizeLanguage,
  normalizeSubtitleStyle,
  parseSubtitleText,
  rankAutoLoadCandidates,
  SUBTITLE_CHARSETS,
  SUBTITLE_EXTENSIONS,
  shiftCues,
  subtitleCueCss,
  subtitleDirection,
  validateCues,
} from './video-subtitles/part-01';
export type {
  CaptionStatus,
  ProviderConfigStatus,
  ProviderCredentialSource,
  ProviderCredentials,
  ProviderSubtitleResult,
} from './video-subtitles/part-02';
export {
  captionStatus,
  editCue,
  mergeCues,
  mergeProviderCredentials,
  normalizeProviderCredentials,
  openSubtitlesHash,
  providerConfigStatus,
  rankProviderResults,
  resolveProviderCredentials,
  splitCue,
} from './video-subtitles/part-02';
