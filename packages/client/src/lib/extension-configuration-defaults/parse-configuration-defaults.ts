/**
 * Parse and validate one extension's `contributes.configurationDefaults`.
 * Malformed entries are refused by name in `errors` and dropped; valid
 * siblings still parse, so one bad default never sinks the contribution.
 */

import { cloneJsonValue } from './clone-json-value';
import type {
  ConfigurationDefaultEntry,
  ConfigurationDefaultsParse,
} from './configuration-defaults-types';

const SETTING_ID = /^[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)*$/;
const LANGUAGE_ID = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseBlock(
  block: Record<string, unknown>,
  extensionId: string,
  languageId: string | undefined,
  entries: ConfigurationDefaultEntry[],
  errors: string[],
  warnings: string[],
): void {
  const where = languageId === undefined ? '' : `[${languageId}] `;
  for (const [settingId, raw] of Object.entries(block)) {
    if (settingId.startsWith('[')) {
      errors.push(
        `${where}"${settingId}" refused: language blocks do not nest inside configurationDefaults`,
      );
      continue;
    }
    if (FORBIDDEN_KEYS.has(settingId) || !SETTING_ID.test(settingId)) {
      errors.push(`${where}"${settingId}" is not a valid setting id`);
      continue;
    }
    const value = cloneJsonValue(raw);
    if (value === undefined) {
      errors.push(`${where}"${settingId}" default is not a JSON value`);
      continue;
    }
    entries.push({
      extensionId,
      settingId,
      ...(languageId === undefined ? {} : { languageId }),
      value,
    });
  }
  if (Object.keys(block).length === 0 && languageId !== undefined) {
    warnings.push(`[${languageId}] block is empty`);
  }
}

/** Validate `contributes.configurationDefaults` from an extension manifest. */
export function parseConfigurationDefaults(
  input: unknown,
  extensionId: string,
): ConfigurationDefaultsParse {
  const entries: ConfigurationDefaultEntry[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!extensionId.trim()) errors.push('extensionId is required');
  if (input === undefined) return { extensionId, entries, errors, warnings };
  if (!isRecord(input)) {
    errors.push('contributes.configurationDefaults must be an object');
    return { extensionId, entries, errors, warnings };
  }
  for (const [key, raw] of Object.entries(input)) {
    const languageMatch = /^\[(.*)\]$/.exec(key);
    if (!languageMatch) {
      parseBlock({ [key]: raw }, extensionId, undefined, entries, errors, warnings);
      continue;
    }
    const languageId = languageMatch[1] as string;
    if (!LANGUAGE_ID.test(languageId)) {
      errors.push(`"${key}" is not a valid language block`);
      continue;
    }
    if (!isRecord(raw)) {
      errors.push(`[${languageId}] block must be an object of setting defaults`);
      continue;
    }
    parseBlock(raw, extensionId, languageId, entries, errors, warnings);
  }
  return { extensionId, entries, errors, warnings };
}
