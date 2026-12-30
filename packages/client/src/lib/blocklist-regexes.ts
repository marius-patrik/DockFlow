import { ALL_BLOCKED } from '@dockflow/plugin-browser/functions/browser-blocklist';

/** Regexes for wisp-js `options.hostname_blacklist`. */
export function blocklistRegexes(extra: readonly string[] = []): RegExp[] {
  return [...ALL_BLOCKED, ...extra].map(
    (domain) => new RegExp(`(^|\\.)${domain.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
  );
}
