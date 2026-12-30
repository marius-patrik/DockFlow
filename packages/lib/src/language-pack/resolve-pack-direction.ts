/**
 * Declared text direction of the language pack serving a language
 * (plan §3: `dockflow.localization.direction`, the metadata VS Code
 * has no field for). Layering matches message resolution (§4.3):
 * later enabled packs win, and a pack serves a language when one of
 * its localizations matches the exact id or its primary subtag.
 * Returns undefined when no serving pack declares a direction, so
 * callers fall back to deriving it from the locale id.
 */

import type { LayoutDirection } from '../layout-direction/resolve-layout-direction';
import { type LanguagePack } from './language-pack-types';

export function resolvePackDirection(
  packs: LanguagePack[],
  languageId: string,
): LayoutDirection | undefined {
  const primary = languageId.split(/[-_]/)[0]?.toLowerCase();
  let declared: LayoutDirection | undefined;
  for (const pack of packs) {
    if (!pack.enabled) continue;
    const direction = pack.manifest.dockflow?.localization?.direction;
    if (direction !== 'ltr' && direction !== 'rtl') continue;
    const serves = pack.manifest.contributes.localizations.some((localization) => {
      const id = localization.languageId;
      return id === languageId || id.split(/[-_]/)[0]?.toLowerCase() === primary;
    });
    if (serves) declared = direction;
  }
  return declared;
}
