/**
 * Resolve one setting through user, extension-default and built-in
 * layers. Precedence, highest first: user language block, user plain,
 * extension language default, extension plain default, built-in default.
 * A user value always beats an extension default.
 */

import { cloneJsonValue } from './clone-json-value';
import type {
  EffectiveSetting,
  JsonValue,
  MergedConfigurationDefaults,
} from './configuration-defaults-types';
import { resolveConfigurationDefault } from './resolve-configuration-default';

export interface EffectiveSettingInputs {
  languageId?: string;
  /** User settings, plain layer (`{ "editor.tabSize": 4 }`). */
  userSettings?: Record<string, unknown>;
  /** User settings for the language (`settings.json` `"[markdown]"` block). */
  userLanguageSettings?: Record<string, unknown>;
  builtinDefault?: JsonValue;
}

export function resolveEffectiveSetting(
  merged: MergedConfigurationDefaults,
  settingId: string,
  inputs: EffectiveSettingInputs = {},
): EffectiveSetting | undefined {
  const userLanguage = inputs.userLanguageSettings?.[settingId];
  if (userLanguage !== undefined) {
    const value = cloneJsonValue(userLanguage);
    if (value !== undefined) return { value, source: 'user-language' };
  }
  const user = inputs.userSettings?.[settingId];
  if (user !== undefined) {
    const value = cloneJsonValue(user);
    if (value !== undefined) return { value, source: 'user' };
  }
  const extensionDefault = resolveConfigurationDefault(merged, settingId, inputs.languageId);
  if (extensionDefault) {
    return {
      value: cloneJsonValue(extensionDefault.value) as JsonValue,
      source:
        extensionDefault.languageId === undefined
          ? 'extension-default'
          : 'extension-language-default',
      extensionId: extensionDefault.extensionId,
    };
  }
  if (inputs.builtinDefault !== undefined) {
    return { value: cloneJsonValue(inputs.builtinDefault) as JsonValue, source: 'builtin-default' };
  }
  return undefined;
}
