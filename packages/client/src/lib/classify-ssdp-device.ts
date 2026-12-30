import type { SsdpDeviceKind } from './video-cast';

export function classifySsdpDevice(
  searchTarget: string | null,
  usn: string | null,
): SsdpDeviceKind {
  const text = `${searchTarget ?? ''} ${usn ?? ''}`;
  if (/MediaRenderer/i.test(text)) return 'media-renderer';
  if (/MediaServer/i.test(text)) return 'media-server';
  if (/ContentDirectory/i.test(text)) return 'content-directory';
  if (/AVTransport/i.test(text)) return 'av-transport';
  return 'other';
}
