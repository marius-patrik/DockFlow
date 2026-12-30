import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';

export function isHlsStream(streamUrl: string): boolean {
  try {
    return new URL(streamUrl).pathname.toLowerCase().endsWith('.m3u8');
  } catch (error) {
    ignoreCaughtError('check hls stream', error, 'an unparseable URL is the invalid-input outcome');
    return false;
  }
}
