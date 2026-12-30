import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type {
  CodeProfile,
  CodeProfileParse,
} from '@dockflow/plugin-code/functions/code-profile/code-profile-types';

const TEXT_SLOTS = ['settings', 'keybindings', 'tasks'] as const;
const KNOWN = new Set(['name', ...TEXT_SLOTS, 'snippets', 'extensions', 'globalState', 'dockflow']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Parse a `.code-profile` file fail-closed: malformed JSON, a missing
 * name, or a known slot of the wrong type is an error naming the slot,
 * never a silent partial import. Unknown keys land in `extra`
 * verbatim (lossless contract), they are not dropped.
 */
export function parseCodeProfile(text: string): CodeProfileParse {
  let raw: unknown;
  try {
    raw = JSON.parse(text.startsWith('\uFEFF') ? text.slice(1) : text);
  } catch (error) {
    ignoreCaughtError(
      'parse code profile',
      error,
      'a non-JSON profile is reported to the caller as an error',
    );
    return { ok: false, error: 'Not valid JSON' };
  }
  if (!isRecord(raw)) return { ok: false, error: 'Profile must be a JSON object' };
  if (typeof raw.name !== 'string' || raw.name.trim() === '') {
    return { ok: false, error: 'Profile "name" must be a non-empty string' };
  }
  const profile: CodeProfile = { name: raw.name, extra: {} };
  for (const slot of TEXT_SLOTS) {
    if (raw[slot] === undefined) continue;
    if (typeof raw[slot] !== 'string') {
      return { ok: false, error: `Profile "${slot}" must be JSONC text (string)` };
    }
    profile[slot] = raw[slot];
  }
  if (raw.snippets !== undefined) {
    if (!isRecord(raw.snippets)) {
      return { ok: false, error: 'Profile "snippets" must be an object of JSONC text' };
    }
    for (const [language, body] of Object.entries(raw.snippets)) {
      if (typeof body !== 'string') {
        return { ok: false, error: `Profile snippet "${language}" must be JSONC text` };
      }
    }
    profile.snippets = raw.snippets as Record<string, string>;
  }
  if (raw.extensions !== undefined) {
    if (!Array.isArray(raw.extensions)) {
      return { ok: false, error: 'Profile "extensions" must be an array' };
    }
    profile.extensions = raw.extensions;
  }
  if (raw.globalState !== undefined) profile.globalState = raw.globalState;
  if (raw.dockflow !== undefined) profile.dockflow = raw.dockflow;
  for (const [key, value] of Object.entries(raw)) {
    if (!KNOWN.has(key)) profile.extra[key] = value;
  }
  return { ok: true, profile };
}
