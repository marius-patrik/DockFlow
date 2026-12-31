import { omitUndefined } from '@dockflow/lib/omit-undefined';
import { COLOUR_FONT_HINTS, type FontStatus } from './type-system';

export function fontStatus(
  usedFamilies: string[],
  installedFamilies: string[],
  flags: Record<string, { colour?: boolean; emoji?: boolean }> = {},
): FontStatus[] {
  const installed = new Map(installedFamilies.map((f) => [f.toLocaleLowerCase(), f]));
  return [...new Set(usedFamilies)].map((family) => {
    const hit = installed.get(family.toLocaleLowerCase());
    const lower = family.toLocaleLowerCase();
    return omitUndefined({
      family,
      installed: Boolean(hit),
      substitute: hit
        ? undefined
        : (installedFamilies.find((f) => /sans/i.test(f)) ?? installedFamilies[0]),
      colourFont: flags[family]?.colour ?? COLOUR_FONT_HINTS.some((h) => lower.includes(h)),
      emoji: flags[family]?.emoji ?? /emoji|pictograph|symbol/i.test(family),
    });
  });
}
