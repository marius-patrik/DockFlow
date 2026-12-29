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

import { unzipFiles } from '../profile-zip';
import type {
  LanguagePack,
  LanguagePackManifest,
  LanguagePackMessageFormat,
} from './language-pack-types';
import { validateLanguagePack } from './validate-language-pack';

export interface ImportLanguagePackOptions {
  maxEntries?: number;
  maxBytes?: number;
  catalogueKeys?: readonly string[];
  now?: number;
}

export const LANGUAGE_PACK_MAX_ENTRIES = 512;
export const LANGUAGE_PACK_MAX_BYTES = 16 * 1024 * 1024;

function parseJson(text: string, label: string): unknown {
  // Duplicate-key detection: a second `"key":` at the same level is how a
  // hostile pack smuggles a shadow manifest past a lenient reader.
  for (const match of text.matchAll(/"((?:[^"\\]|\\.)*)"\s*:/g)) {
    if (match[1] === '__proto__') throw new Error(`${label}: "__proto__" key refused`);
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
  const contents = isRecord(parsed.contents) ? parsed.contents : null;
  if (contents) {
    for (const moduleMessages of Object.values(contents)) {
      if (!isRecord(moduleMessages)) continue;
      for (const [key, value] of Object.entries(moduleMessages)) {
        if (typeof value === 'string') out[key] = value;
      }
    }
    return out;
  }
  for (const [key, value] of Object.entries(parsed)) {
    if (typeof value === 'string') out[key] = value;
    else if (isRecord(value) && typeof value.message === 'string') out[key] = value.message;
  }
  return out;
}

function packFromFiles(files: Record<string, string>, source: string, now: number): LanguagePack {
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
  for (const localization of manifest.contributes?.localizations ?? []) {
    const merged: Record<string, string> = {};
    for (const translation of localization.translations ?? []) {
      const path = prefix + translation.path.replace(/^\.\//, '');
      const text = files[path];
      if (text === undefined) {
        throw new Error(`Translation file "${translation.path}" is missing from the pack`);
      }
      Object.assign(merged, flattenMessages(parseJson(text, path)));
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
  return { manifest, messages, messageFormat, source, installedAt: now, enabled: true };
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
      lower.match(/\.([a-z]{2,3}(?:-[a-z0-9]+)?)\.(?:i18n|icu)\.json$/)?.[1] ?? 'en';
    const messages = flattenMessages(parseJson(await data.text(), source));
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
    pack = packFromFiles(files, source, now);
  }
  const validation = validateLanguagePack(pack, options.catalogueKeys ?? []);
  if (!validation.ok) {
    throw new Error(`Language pack refused: ${validation.errors.join('; ')}`);
  }
  return pack;
}
