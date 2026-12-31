import {
  type LayoutDirection,
  type LocaleTextInfo,
  RTL_LANGUAGES,
  RTL_SCRIPTS,
} from './resolve-layout-direction';

/** `Intl.Locale` textInfo, whichever spelling the platform ships. */
function textInfoDirection(locale: Intl.Locale): LayoutDirection | null {
  const candidate = locale as Intl.Locale & {
    getTextInfo?: () => LocaleTextInfo;
    textInfo?: LocaleTextInfo;
  };
  const direction = candidate.getTextInfo?.().direction ?? candidate.textInfo?.direction;
  return direction === 'ltr' || direction === 'rtl' ? direction : null;
}

export function localeDirection(locale: unknown): LayoutDirection {
  if (typeof locale !== 'string' || !locale.trim()) return 'ltr';
  const tag = locale.trim().replace(/_/g, '-');
  try {
    const parsed = new Intl.Locale(tag);
    // An explicit script subtag is the author stating the script:
    // it decides in both directions.
    if (parsed.script) return RTL_SCRIPTS.has(parsed.script) ? 'rtl' : 'ltr';
    const maximisedScript = parsed.maximize().script;
    if (maximisedScript && RTL_SCRIPTS.has(maximisedScript)) return 'rtl';
    if (RTL_LANGUAGES.has(parsed.language.toLowerCase())) return 'rtl';
    return textInfoDirection(parsed) ?? 'ltr';
  } catch {
    const primary = tag.toLowerCase().split('-')[0] ?? '';
    return RTL_LANGUAGES.has(primary) ? 'rtl' : 'ltr';
  }
}
