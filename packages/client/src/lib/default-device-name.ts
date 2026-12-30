import { BROWSER_NAMES, OS_NAMES } from '@dockflow/plugin-music/functions/music-devices';

export function defaultDeviceName(userAgent: string, platform = ''): string {
  const browser = BROWSER_NAMES.find(([pattern]) => pattern.test(userAgent))?.[1] ?? '';
  const os =
    OS_NAMES.find(([pattern]) => pattern.test(userAgent))?.[1] ??
    (/mac/i.test(platform) ? 'macOS' : '');
  if (browser && os) return `${browser} on ${os}`;
  return browser || os || 'Dockflow device';
}
