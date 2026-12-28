/**
 * Video slice 10 (parity §7 Subtitles & Captions): pure subtitle logic.
 * Format parsing/serialising (SRT, WebVTT, ASS/SSA, MicroDVD/SubViewer
 * SUB, SBV, TTML, MPL2), legacy-encoding detection, auto-load filename
 * matching, track preference selection (language/forced/SDH), text
 * styling preferences, cue editor operations and OpenSubtitles-class
 * provider hash + result ranking. Server I/O lives in
 * src/server/video-subtitles.ts; rendering in the Video panel.
 */

/** Split into declaration parts under ./video-subtitles/ so no single file is a god-file. */
export {
  SUBTITLE_EXTENSIONS,
  isSubtitleFileName,
  detectSubtitleFormat,
  SUBTITLE_CHARSETS,
  detectSubtitleCharset,
  decodeSubtitleBytes,
  parseSubtitleText,
  cuesToSrt,
  cuesToVtt,
  cuesToAss,
  cuesToFormat,
  normalizeLanguage,
  rankAutoLoadCandidates,
  DEFAULT_SUBTITLE_PREFERENCES,
  isSdhTrack,
  chooseSubtitleTrack,
  DEFAULT_SUBTITLE_STYLE,
  normalizeSubtitleStyle,
  subtitleCueCss,
  subtitleDirection,
  validateCues,
  shiftCues,
} from './video-subtitles/part-01';
export type {
  SubtitleFormat,
  SubtitleCharset,
  SubtitleCandidate,
  SubtitleTrackInfo,
  SubtitlePreferences,
  SubtitleStyle,
  CueIssue,
} from './video-subtitles/part-01';
export {
  splitCue,
  mergeCues,
  editCue,
  openSubtitlesHash,
  normalizeProviderCredentials,
  mergeProviderCredentials,
  resolveProviderCredentials,
  providerConfigStatus,
  rankProviderResults,
  captionStatus,
} from './video-subtitles/part-02';
export type {
  ProviderSubtitleResult,
  ProviderCredentials,
  ProviderCredentialSource,
  ProviderConfigStatus,
  CaptionStatus,
} from './video-subtitles/part-02';
