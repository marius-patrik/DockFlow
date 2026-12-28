/**
 * Format the app version for the app-version shell element
 * (`general.appVersionFormat`). Junk values fall back to the default
 * name + version; `hidden` renders nothing.
 */
export type AppVersionFormat = 'name-version' | 'version' | 'plain' | 'hidden';

export function formatAppVersion(format: unknown, version: string): string {
  switch (format) {
    case 'version':
      return `v${version}`;
    case 'plain':
      return version;
    case 'hidden':
      return '';
    default:
      return `Dockflow ${version}`;
  }
}
