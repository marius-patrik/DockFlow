/**
 * Language-pack distribution import (PLAN row 77, plan §5/§6): a `.vsix`/
 * `.zip` (VS Code layout `extension/package.json` + translation files, or
 * a bare folder zip), or a single `*.i18n.json` / `*.icu.json` override.
 * Archive safety: entry-count and uncompressed-size caps (configurable),
 * zip-slip names refused, duplicate JSON keys refused, code-free
 * validation before anything is installed. File/URL install is the
 * baseline and works offline; a gallery stays a later decision.
 * Form follows function.
 */

import { unzipFiles } from '../unzip-files';
import type {
  LanguagePack,
  LanguagePackManifest,
  LanguagePackMessageFormat,
} from './language-pack-types';
import { parseCanonicalPayload } from './parse-canonical-payload';
import { validateLanguagePack } from './validate-language-pack';

export interface ImportLanguagePackOptions {
  maxEntries?: number;
  maxBytes?: number;
  catalogueKeys?: readonly string[];
  /** Source catalogue text -> key, for harvesting source-as-key
   * `bundle.l10n.<locale>.json` files (plan §6.2). */
  sourceCatalogue?: Record<string, string>;
  /** Source catalogue key -> text, for placeholder validation. */
  catalogueMessages?: Record<string, string>;
  now?: number;
}

export const LANGUAGE_PACK_MAX_ENTRIES = 512;
export const LANGUAGE_PACK_MAX_BYTES = 16 * 1024 * 1024;

/**
 * Parse pack JSON refusing duplicate keys at any object level and
 * `__proto__` keys (plan §5): a shadow key is how a hostile pack
 * smuggles a second manifest past a lenient reader, so detection is
 * a real scan of the token stream, not a regex over key names.
 */
function parseJson(text: string, label: string): unknown {
  const stack: (Set<string> | null)[] = [];
  let i = 0;
  while (i < text.length) {
    const char = text[i] as string;
    if (char === '"') {
      let j = i + 1;
      let raw = '';
      while (j < text.length && text[j] !== '"') {
        if (text[j] === '\\') {
          raw += text.slice(j, j + 2);
          j += 2;
        } else {
          raw += text[j];
          j += 1;
        }
      }
      let k = j + 1;
      while (k < text.length && ' \t\n\r'.includes(text[k] as string)) k += 1;
      if (text[k] === ':') {
        const key = JSON.parse(`"${raw}"`) as string;
        if (key === '__proto__') throw new Error(`${label}: "__proto__" key refused`);
        const scope = stack[stack.length - 1];
        if (scope) {
          if (scope.has(key)) throw new Error(`${label}: duplicate key "${key}" refused`);
          scope.add(key);
        }
      }
      i = j + 1;
      continue;
    }
    if (char === '{') stack.push(new Set());
    else if (char === '[') stack.push(null);
    else if (char === '}' || char === ']') stack.pop();
    i += 1;
  }
  return JSON.parse(text) as unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Flatten Microsoft i18n `contents` modules (or a flat ICU map) to keys. */
function flattenMessages(parsed: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!isRecord(parsed)) return out;
  if (isRecord(parsed.contents)) {
    // Canonical payload (row 75): duplicate keys across modules refuse.
    return parseCanonicalPayload(parsed).messages;
  }
  for (const [key, value] of Object.entries(parsed)) {
    if (typeof value === 'string') out[key] = value;
    else if (isRecord(value) && typeof value.message === 'string') out[key] = value.message;
  }
  return out;
}

/** Normalise source text for catalogue matching (plan §6.2). */
function normaliseSource(text: string): string {
  return text
    .replace(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g, '{$1}')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Harvest a source-as-key `bundle.l10n.<locale>.json` map: entries
 * whose source text matches the catalogue become that key's message;
 * unmatched entries are kept under their source text (reported as
 * unknown keys by validation, never dropped).
 */
function harvestL10n(
  parsed: unknown,
  sourceCatalogue: Record<string, string> | undefined,
): Record<string, string> {
  const byNormalised = new Map<string, string>();
  for (const [source, key] of Object.entries(sourceCatalogue ?? {})) {
    byNormalised.set(normaliseSource(source), key);
  }
  const out: Record<string, string> = {};
  for (const [source, value] of Object.entries(flattenMessages(parsed))) {
    out[byNormalised.get(normaliseSource(source)) ?? source] = value;
  }
  return out;
}

function packFromFiles(
  files: Record<string, string>,
  source: string,
  now: number,
  sourceCatalogue?: Record<string, string>,
): LanguagePack {
  const manifestPath =
    Object.keys(files).find((name) => name === 'extension/package.json') ??
    Object.keys(files).find((name) => name === 'package.json') ??
    Object.keys(files).find((name) => name.endsWith('/package.json'));
  if (!manifestPath) throw new Error('Language pack has no package.json manifest');
  const prefix = manifestPath.slice(0, manifestPath.length - 'package.json'.length);
  const manifest = parseJson(files[manifestPath] as string, manifestPath) as LanguagePackManifest;
  const dockflow = manifest.dockflow?.localization;
  const messageFormat: LanguagePackMessageFormat = dockflow?.messageFormat ?? 'vscode';
  const messages: LanguagePack['messages'] = {};
  const foreignMessages: NonNullable<LanguagePack['foreignMessages']> = {};
  for (const localization of manifest.contributes?.localizations ?? []) {
    const merged: Record<string, string> = {};
    for (const translation of localization.translations ?? []) {
      const path = prefix + translation.path.replace(/^\.\//, '');
      const text = files[path];
      if (text === undefined) {
        throw new Error(`Translation file "${translation.path}" is missing from the pack`);
      }
      const flattened = flattenMessages(parseJson(text, path));
      if (translation.id === 'dockflow.dockflow' || translation.id.startsWith('dockflow.')) {
        Object.assign(merged, flattened);
      } else {
        // A real VS Code pack's own files (plan §6.1): preserved
        // verbatim for lossless re-export, never merged into
        // Dockflow keys they do not name.
        foreignMessages[localization.languageId] = {
          ...foreignMessages[localization.languageId],
          [translation.id]: flattened,
        };
      }
    }
    if (messageFormat === 'icu' && dockflow?.icuPath) {
      const path = prefix + dockflow.icuPath.replace(/^\.\//, '');
      const text = files[path];
      if (text !== undefined) {
        const parsed = parseJson(text, path);
        // Exported ICU packs nest per language; hand-authored ones are flat.
        const nested =
          isRecord(parsed) && isRecord(parsed[localization.languageId])
            ? parsed[localization.languageId]
            : parsed;
        Object.assign(merged, flattenMessages(nested));
      }
    }
    messages[localization.languageId] = merged;
  }
  // bundle.l10n.<locale>.json harvest (plan §6.2): runtime strings an
  // existing VS Code extension already translated.
  const l10nDir =
    typeof manifest.l10n === 'string' ? `${prefix}${manifest.l10n.replace(/^\.\//, '')}/` : null;
  for (const name of Object.keys(files)) {
    const match = name.match(/bundle\.l10n\.([a-z]{2,3}(?:-[a-z0-9]+)?)\.json$/i);
    if (!match || (l10nDir && !name.startsWith(l10nDir))) continue;
    const languageId = (match[1] as string).toLowerCase();
    const harvested = harvestL10n(parseJson(files[name] as string, name), sourceCatalogue);
    messages[languageId] = { ...harvested, ...messages[languageId] };
    if (
      !manifest.contributes?.localizations?.some(
        (entry) => entry.languageId.toLowerCase() === languageId,
      )
    ) {
      manifest.contributes = {
        localizations: [
          ...(manifest.contributes?.localizations ?? []),
          {
            languageId,
            languageName: languageId,
            localizedLanguageName: languageId,
            translations: [],
          },
        ],
      };
    }
  }
  // package.nls[.locale].json: the pack's own name/description strings.
  const manifestStrings: Record<string, Record<string, string>> = {};
  for (const name of Object.keys(files)) {
    const match = name.match(/(?:^|\/)package\.nls(?:\.([a-z]{2,3}(?:-[a-z0-9]+)?))?\.json$/i);
    if (!match) continue;
    manifestStrings[(match[1] ?? '').toLowerCase()] = flattenMessages(
      parseJson(files[name] as string, name),
    );
  }
  return {
    manifest,
    messages,
    messageFormat,
    source,
    installedAt: now,
    enabled: true,
    ...(Object.keys(foreignMessages).length > 0 ? { foreignMessages } : {}),
    ...(Object.keys(manifestStrings).length > 0 ? { manifestStrings } : {}),
  };
}

/**
 * Import a pack from archive bytes or a bare message file. Throws with a
 * human-readable reason on any safety/validation failure — nothing is
 * installed from a refused pack.
 */
export async function importLanguagePack(
  data: Blob,
  source: string,
  options: ImportLanguagePackOptions = {},
): Promise<LanguagePack> {
  const maxBytes = options.maxBytes ?? LANGUAGE_PACK_MAX_BYTES;
  if (data.size > maxBytes) {
    throw new Error(`Language pack is ${data.size} bytes; the limit is ${maxBytes}`);
  }
  const now = options.now ?? Date.now();
  const lower = source.toLowerCase();
  let pack: LanguagePack;
  if (lower.endsWith('.i18n.json') || lower.endsWith('.icu.json') || lower.endsWith('.json')) {
    const format: LanguagePackMessageFormat = lower.endsWith('.icu.json') ? 'icu' : 'vscode';
    const languageId =
      lower.match(/\.([a-z]{2,3}(?:-[a-z0-9]+)?)\.(?:i18n|icu)\.json$/)?.[1] ??
      lower.match(/bundle\.l10n\.([a-z]{2,3}(?:-[a-z0-9]+)?)\.json$/)?.[1] ??
      lower.match(/package\.nls\.([a-z]{2,3}(?:-[a-z0-9]+)?)\.json$/)?.[1] ??
      'en';
    const parsedBare = parseJson(await data.text(), source);
    const messages = lower.includes('bundle.l10n.')
      ? harvestL10n(parsedBare, options.sourceCatalogue)
      : flattenMessages(parsedBare);
    pack = {
      manifest: {
        name: `dockflow-language-override-${languageId}`,
        publisher: 'dockflow',
        version: '0.1.0',
        categories: ['Language Packs'],
        contributes: {
          localizations: [
            {
              languageId,
              languageName: languageId,
              localizedLanguageName: languageId,
              translations: [{ id: 'dockflow.dockflow', path: `./${source}` }],
            },
          ],
        },
        dockflow: { localization: { formatVersion: 1, messageFormat: format } },
      },
      messages: { [languageId]: messages },
      messageFormat: format,
      source,
      installedAt: now,
      enabled: true,
    };
  } else {
    const files = await unzipFiles(data);
    const names = Object.keys(files);
    const maxEntries = options.maxEntries ?? LANGUAGE_PACK_MAX_ENTRIES;
    if (names.length > maxEntries) {
      throw new Error(`Language pack has ${names.length} entries; the limit is ${maxEntries}`);
    }
    let total = 0;
    for (const name of names) {
      if (name.startsWith('/') || name.split('/').includes('..')) {
        throw new Error(`Archive entry "${name}" escapes the package`);
      }
      total += (files[name] as string).length;
    }
    if (total > maxBytes) {
      throw new Error(`Language pack expands to ${total} bytes; the limit is ${maxBytes}`);
    }
    pack = packFromFiles(files, source, now, options.sourceCatalogue);
  }
  const validation = validateLanguagePack(
    pack,
    options.catalogueKeys ?? Object.keys(options.catalogueMessages ?? {}),
    options.catalogueMessages ?? {},
  );
  if (!validation.ok) {
    throw new Error(`Language pack refused: ${validation.errors.join('; ')}`);
  }
  return pack;
}
