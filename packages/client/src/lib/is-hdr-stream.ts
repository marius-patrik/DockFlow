import type { MediaStreamDetail } from './video-metadata';

export function isHdrStream(stream: MediaStreamDetail): boolean {
  const transfer = (stream.colorTransfer ?? '').toLowerCase();
  return (
    transfer.includes('smpte2084') ||
    transfer.includes('arib-std-b67') ||
    (stream.colorPrimaries ?? '').toLowerCase().includes('bt2020')
  );
}
