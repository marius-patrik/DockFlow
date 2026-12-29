/** First day of week for a locale (1 = Monday … 7 = Sunday),
 * Monday when the runtime has no week info for it. Runtimes expose
 * week info as either the `weekInfo` property or `getWeekInfo()`. */
export function localeFirstDay(locale: string): number {
  try {
    const intlLocale = new Intl.Locale(locale) as Intl.Locale & {
      weekInfo?: { firstDay: number };
      getWeekInfo?: () => { firstDay: number };
    };
    const firstDay = intlLocale.weekInfo?.firstDay ?? intlLocale.getWeekInfo?.().firstDay;
    if (firstDay !== undefined && firstDay >= 1 && firstDay <= 7) return firstDay;
  } catch {
    // Unknown locale tag: fall through to Monday.
  }
  return 1;
}
