/**
 * Community translation flow (UX §19): in-app string reporting and
 * contribution both land on the public repo — a prefilled issue for
 * a wrong/missing string, and the locale sources for a contribution.
 * Pure URL building so the exact destination is unit-tested; the
 * caller opens it in a new tab, nothing is sent silently.
 */
const REPO = 'https://github.com/marius-patrik/DockFlow';

export function buildTranslationReportUrl(input: {
  locale: string;
  /** i18n key of the string, when the reporter knows it. */
  key?: string | undefined;
  /** The text as currently shown. */
  current?: string | undefined;
}): string {
  const locale = input.locale.trim() || 'en';
  const title = input.key ? `[i18n:${locale}] ${input.key}` : `[i18n:${locale}] Translation issue`;
  const body = [
    `Locale: ${locale}`,
    input.key ? `Key: \`${input.key}\`` : 'Key: (where did you see it? panel / dialog / menu)',
    input.current ? `Current text: ${input.current}` : 'Current text:',
    'Suggested text:',
    '',
    'Context (screenshot welcome):',
  ].join('\n');
  const params = new URLSearchParams({
    template: 'translation.yml',
    title,
    body,
    labels: 'i18n',
  });
  return `${REPO}/issues/new?${params.toString()}`;
}

/** Where a contributor edits the shipped locale sources. */
export function translationContributionUrl(locale: string): string {
  const code = ['en', 'cs', 'sk'].includes(locale) ? locale : 'en';
  return `${REPO}/tree/dev/packages/client/src/i18n/${code}`;
}
