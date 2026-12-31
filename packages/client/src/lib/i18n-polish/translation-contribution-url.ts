import { REPO } from './build-translation-report-url';

/** Where a contributor edits the shipped locale sources. */
export function translationContributionUrl(locale: string): string {
  const code = ['en', 'cs', 'sk'].includes(locale) ? locale : 'en';
  return `${REPO}/tree/dev/packages/client/src/i18n/${code}`;
}
