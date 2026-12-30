/**
 * Live RTL pack check mechanism (language-pack plan §8.4): applying a
 * language to the document element sets `lang` and `dir` together,
 * with precedence user setting (`general.layoutDirection`) > serving
 * pack's declared direction > locale script derivation. The i18n
 * language-change hook and the settings apply path both call this, so
 * installing/switching to an RTL pack mirrors the chrome live and
 * switching back restores ltr. The element is a parameter so the
 * mechanism is headless-verifiable without a browser.
 */

import type { LanguagePack } from '../language-pack/language-pack-types';
import { resolvePackDirection } from '../language-pack/resolve-pack-direction';
import { type LayoutDirection, resolveLayoutDirection } from './resolve-layout-direction';

export interface DirectionDocumentElement {
  lang: string;
  dir: string;
  dataset: Record<string, string | undefined>;
}

export function applyHtmlDirection(
  element: DirectionDocumentElement,
  language: string,
  packs: LanguagePack[],
  setting: unknown = element.dataset.layoutDirectionOverride ?? 'auto',
): LayoutDirection {
  element.lang = language;
  if (setting === 'ltr' || setting === 'rtl') {
    element.dataset.layoutDirectionOverride = setting;
  } else {
    delete element.dataset.layoutDirectionOverride;
  }
  const direction = resolveLayoutDirection(
    setting,
    language,
    resolvePackDirection(packs, language),
  );
  element.dir = direction;
  return direction;
}
