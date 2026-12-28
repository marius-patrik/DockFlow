/** Part 2 of 2 — split from ../video-subtitles.ts; entry re-exports all parts. */
import type { Cue } from '../video-more';
import { normalizeLanguage } from './part-01';

export function splitCue(cues: Cue[], index: number, atSec?: number): Cue[] {
  const cue = cues[index];
  if (!cue) return cues;
  const at = atSec ?? (cue.startSec + cue.endSec) / 2;
  if (at <= cue.startSec || at >= cue.endSec) return cues;
  const words = cue.text.split(/\s+/);
  const ratio = (at - cue.startSec) / (cue.endSec - cue.startSec);
  const cut = Math.min(words.length - 1, Math.max(1, Math.round(words.length * ratio)));
  const first = { startSec: cue.startSec, endSec: at, text: words.slice(0, cut).join(' ') };
  const second = { startSec: at, endSec: cue.endSec, text: words.slice(cut).join(' ') };
  return [...cues.slice(0, index), first, second, ...cues.slice(index + 1)];
}

export function mergeCues(cues: Cue[], index: number): Cue[] {
  const cue = cues[index];
  const next = cues[index + 1];
  if (!cue || !next) return cues;
  const merged = {
    startSec: cue.startSec,
    endSec: next.endSec,
    text: `${cue.text}\n${next.text}`,
  };
  return [...cues.slice(0, index), merged, ...cues.slice(index + 2)];
}

export function editCue(cues: Cue[], index: number, patch: Partial<Cue>): Cue[] {
  return cues.map((cue, i) => {
    if (i !== index) return cue;
    const next = { ...cue, ...patch };
    next.startSec = Math.max(0, next.startSec);
    next.endSec = Math.max(next.startSec + 0.1, next.endSec);
    return next;
  });
}

// ------------------------------------------------------------- provider --

/**
 * OpenSubtitles movie hash: file size + sum of little-endian uint64
 * words of the first and last 64 KiB, modulo 2^64, hex padded.
 */
export function openSubtitlesHash(sizeBytes: number, head: Uint8Array, tail: Uint8Array): string {
  const mask = (1n << 64n) - 1n;
  let hash = BigInt(Math.trunc(sizeBytes)) & mask;
  const add = (chunk: Uint8Array) => {
    const view = new DataView(chunk.buffer, chunk.byteOffset, chunk.byteLength);
    for (let offset = 0; offset + 8 <= chunk.byteLength; offset += 8)
      hash = (hash + view.getBigUint64(offset, true)) & mask;
  };
  add(head.subarray(0, 65536));
  add(tail.subarray(0, 65536));
  return hash.toString(16).padStart(16, '0');
}

export interface ProviderSubtitleResult {
  fileId: number;
  language: string | null;
  release: string;
  downloads: number;
  rating: number;
  hearingImpaired: boolean;
  foreignPartsOnly: boolean;
  hashMatch: boolean;
}

export interface ProviderCredentials {
  apiKey: string | null;
  username: string | null;
  password: string | null;
}

export type ProviderCredentialSource = 'user' | 'server-env' | null;

export interface ProviderConfigStatus {
  /** Search needs only an API key. */
  searchConfigured: boolean;
  /** Download additionally needs the provider account login. */
  downloadConfigured: boolean;
  apiKeySource: ProviderCredentialSource;
  accountSource: ProviderCredentialSource;
  /** True when the caller has any credential saved on their account. */
  userConfigured: boolean;
}

export const cleanCredential = (value: string | null | undefined, trim = true): string | null => {
  if (typeof value !== 'string') return null;
  const cleaned = trim ? value.trim() : value;
  return cleaned ? cleaned : null;
};

export function normalizeProviderCredentials(
  input: Partial<ProviderCredentials> | null | undefined,
): ProviderCredentials {
  return {
    apiKey: cleanCredential(input?.apiKey),
    username: cleanCredential(input?.username),
    password: cleanCredential(input?.password, false),
  };
}

/**
 * Merge a settings patch into saved credentials: `undefined` keeps the
 * saved value, an empty string clears that field, anything else sets it.
 * Lets the panel update one field without re-typing (or ever receiving)
 * the others.
 */
export function mergeProviderCredentials(
  existing: Partial<ProviderCredentials> | null | undefined,
  patch: Partial<Record<keyof ProviderCredentials, string | undefined>>,
): ProviderCredentials {
  const base = normalizeProviderCredentials(existing);
  const next = { ...base };
  for (const field of ['apiKey', 'username', 'password'] as const) {
    const value = patch[field];
    if (value === undefined) continue;
    next[field] = cleanCredential(value, field !== 'password');
  }
  return next;
}

/**
 * Resolve effective provider credentials. The user's own saved setting
 * wins per field; the server environment is only a fallback for
 * deployments that pre-configure a shared key. No key is hardcoded.
 */
export function resolveProviderCredentials(
  user: Partial<ProviderCredentials> | null | undefined,
  env: Partial<ProviderCredentials> | null | undefined,
): ProviderCredentials & { status: ProviderConfigStatus } {
  const own = normalizeProviderCredentials(user);
  const fallback = normalizeProviderCredentials(env);
  const pick = (field: keyof ProviderCredentials) => own[field] ?? fallback[field];
  const source = (field: keyof ProviderCredentials): ProviderCredentialSource =>
    own[field] ? 'user' : fallback[field] ? 'server-env' : null;
  const apiKey = pick('apiKey');
  const username = pick('username');
  const password = pick('password');
  const accountSource =
    username && password ? (own.username && own.password ? 'user' : 'server-env') : null;
  return {
    apiKey,
    username,
    password,
    status: {
      searchConfigured: apiKey !== null,
      downloadConfigured: apiKey !== null && username !== null && password !== null,
      apiKeySource: source('apiKey'),
      accountSource,
      userConfigured: Boolean(own.apiKey || own.username || own.password),
    },
  };
}

/** Status-only view: safe to return to the client, carries no secret. */
export function providerConfigStatus(
  user: Partial<ProviderCredentials> | null | undefined,
  env: Partial<ProviderCredentials> | null | undefined,
): ProviderConfigStatus {
  return resolveProviderCredentials(user, env).status;
}

export function rankProviderResults(
  results: ProviderSubtitleResult[],
  preferredLanguages: string[] = [],
  preferSdh = false,
): ProviderSubtitleResult[] {
  const preferred = preferredLanguages.map((l) => normalizeLanguage(l)).filter(Boolean) as string[];
  const score = (result: ProviderSubtitleResult) => {
    let value = 0;
    if (result.hashMatch) value += 1000;
    const at = preferred.indexOf(normalizeLanguage(result.language) ?? '');
    if (at >= 0) value += 200 - at * 20;
    value += Math.min(100, Math.log10(result.downloads + 1) * 25);
    value += result.rating * 5;
    if (result.hearingImpaired) value += preferSdh ? 15 : -15;
    if (result.foreignPartsOnly) value -= 40;
    return value;
  };
  return [...results].sort((a, b) => score(b) - score(a));
}

// ------------------------------------------------- captions / teletext --

export interface CaptionStatus {
  cea608: boolean;
  cea708: boolean;
  teletext: boolean;
  embeddedFonts: Array<{ index: number; codec: string; title: string | null }>;
  notes: string[];
}

/** Classify CC/teletext/font facts from probe streams, stated plainly. */
export function captionStatus(
  streams: Array<{ index: number; kind: string; codec: string; title?: string | null }>,
): CaptionStatus {
  const cea608 = streams.some((s) => /eia_608|cea_608|ccaption/i.test(s.codec));
  const cea708 = streams.some((s) => /eia_708|cea_708/i.test(s.codec));
  const teletext = streams.some((s) => /teletext|dvb_teletext/i.test(s.codec));
  const embeddedFonts = streams
    .filter((s) => s.kind === 'attachment')
    .map((s) => ({ index: s.index, codec: s.codec, title: s.title ?? null }));
  const notes: string[] = [];
  if (cea608 || cea708)
    notes.push(
      'Closed captions are embedded in the video stream; extraction runs server-side when requested.',
    );
  if (teletext)
    notes.push(
      'Teletext subtitles are present; Dockflow states them here and extracts text pages server-side where ffmpeg exposes them.',
    );
  if (embeddedFonts.length > 0)
    notes.push(`${embeddedFonts.length} embedded font attachment(s) honoured by the ASS renderer.`);
  return { cea608, cea708, teletext, embeddedFonts, notes };
}
