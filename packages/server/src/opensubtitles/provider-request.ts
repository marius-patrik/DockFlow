import type { fetchUpstream } from '../fetch-upstream';

export type OpenSubtitlesFetch = typeof fetchUpstream;

/** No API key saved for the account: fail closed, name the fix. */
export class OpenSubtitlesNotConfiguredError extends Error {
  constructor() {
    super(
      'Subtitle provider is not configured: add your own OpenSubtitles API key in Keychain → Service keys or Video → Subtitles (free key from opensubtitles.com). Local/auto-load subtitles work without it.',
    );
    this.name = 'OpenSubtitlesNotConfiguredError';
  }
}

/** API key saved, but download also needs the account login. */
export class OpenSubtitlesAccountRequiredError extends Error {
  constructor() {
    super(
      'Subtitle download needs your OpenSubtitles account: add username + password in Keychain → Service keys or Video → Subtitles.',
    );
    this.name = 'OpenSubtitlesAccountRequiredError';
  }
}

/** The provider answered, but not with a usable success. */
export class OpenSubtitlesProviderError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'OpenSubtitlesProviderError';
    this.status = status;
  }
}

export const PROVIDER_BASE = 'https://api.opensubtitles.com/api/v1';

/** Search/login/download JSON answers are small; cap well above them. */
export const MAX_PROVIDER_JSON_BYTES = 4 * 1024 * 1024;

export interface OpenSubtitlesRequestInit {
  method?: string;
  headers?: [string, string][];
  body?: string;
  maxBytes?: number;
}
