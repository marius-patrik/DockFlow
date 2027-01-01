/**
 * Language-pack validation (plan §5): manifest schema, valid BCP-47 ids,
 * code-free enforcement (localizations only — `main`/activation/other
 * contribution points are refused, installing never executes anything),
 * referenced paths stay inside the package, message checks (ICU syntax
 * and categories, placeholder inventory) and coverage against the source
 * catalogue keys when supplied. Unknown message keys are kept with a
 * warning for forward compatibility. Form follows function.
 */

import type { LanguagePack, LanguagePackValidation } from './language-pack-types';
import { validateIcuMessage } from './validate-icu-message';

const CODE_FIELDS = ['main', 'browser', 'activationEvents', 'scripts'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function placeholders(message: string): string[] {
  return [...message.matchAll(/\{\{?\s*([A-Za-z0-9_]+)\s*(?:[,}]|\}\})/g)].map(
    (match) => match[1] as string,
  );
}

/** Validate an imported pack; `catalogueKeys` enables coverage counting. */
export function validateLanguagePack(
  pack: LanguagePack,
  catalogueKeys: readonly string[] = [],
  catalogueMessages: Record<string, string> = {},
): LanguagePackValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const manifest = pack.manifest as unknown as Record<string, unknown>;

  for (const field of ['name', 'publisher', 'version']) {
    if (typeof manifest[field] !== 'string' || !(manifest[field] as string).trim()) {
      errors.push(`manifest.${field} is required`);
    }
  }
  for (const field of CODE_FIELDS) {
    if (field in manifest) {
      errors.push(`manifest.${field} refused: language packs are code-free data`);
    }
  }
  const contributes = isRecord(manifest.contributes) ? manifest.contributes : {};
  for (const point of Object.keys(contributes)) {
    if (point !== 'localizations') {
      errors.push(`contributes.${point} refused: language packs contribute localizations only`);
    }
  }
  const declaredDirection = pack.manifest.dockflow?.localization?.direction;
  if (
    declaredDirection !== undefined &&
    declaredDirection !== 'ltr' &&
    declaredDirection !== 'rtl'
  ) {
    errors.push(
      `dockflow.localization.direction "${String(declaredDirection)}" is not "ltr" or "rtl"`,
    );
  }
  const localizations = pack.manifest.contributes?.localizations ?? [];
  if (localizations.length === 0) errors.push('contributes.localizations is required');

  const coverage: LanguagePackValidation['coverage'] = {};
  for (const localization of localizations) {
    try {
      // Throws RangeError for structurally invalid BCP-47.
      new Intl.Locale(localization.languageId);
    } catch {
      errors.push(`languageId "${localization.languageId}" is not valid BCP-47`);
      continue;
    }
    for (const translation of localization.translations ?? []) {
      const path = translation.path.replace(/^\.\//, '');
      if (path.startsWith('/') || path.split('/').includes('..')) {
        errors.push(`translation path "${translation.path}" escapes the package`);
      }
    }
    const messages = pack.messages[localization.languageId] ?? {};
    for (const [key, message] of Object.entries(messages)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
        errors.push(`message key "${key}" refused`);
        continue;
      }
      if (!message.trim()) {
        warnings.push(`${localization.languageId}:${key} is empty and counts as missing`);
        continue;
      }
      let used: string[];
      if (pack.messageFormat === 'icu') {
        const result = validateIcuMessage(message, localization.languageId);
        used = result.arguments;
        for (const error of result.errors) {
          errors.push(`${localization.languageId}:${key}: ${error}`);
        }
      } else {
        used = placeholders(message);
        if (used.length === 0 && /\{\{/.test(message)) {
          warnings.push(`${localization.languageId}:${key} uses i18next {{ }} placeholders`);
        }
      }
      // Placeholder inventory must match the source string (plan §5):
      // a renamed/dropped placeholder renders broken text, so it is
      // an error for that string, not a warning. Suffix keys check
      // against their base key.
      const sourceMessage =
        catalogueMessages[key] ?? catalogueMessages[key.split('#')[0] as string];
      if (sourceMessage !== undefined) {
        const expected = [...new Set(placeholders(sourceMessage))].sort();
        const actual = [...new Set(used)].sort();
        if (expected.join(',') !== actual.join(',')) {
          errors.push(
            `${localization.languageId}:${key}: placeholders {${actual.join(', ')}} do not match source {${expected.join(', ')}}`,
          );
        }
      }
      if (catalogueKeys.length > 0 && !catalogueKeys.includes(key)) {
        warnings.push(`${localization.languageId}:${key} is not in the source catalogue (kept)`);
      }
    }
    if (catalogueKeys.length > 0) {
      const translated = catalogueKeys.filter((key) => messages[key]?.trim()).length;
      coverage[localization.languageId] = {
        translated,
        total: catalogueKeys.length,
        percent: Math.round((translated / catalogueKeys.length) * 100),
      };
    }
  }
  return { ok: errors.length === 0, errors, warnings, coverage };
}
