import { detectTextEncoding } from './detect-text-encoding';
import type { TextEncoding } from './file-formats';

export function decodeText(bytes: Uint8Array, encoding?: TextEncoding): string {
  const detected = encoding ?? detectTextEncoding(bytes);
  const label = detected === 'windows-1252' ? 'windows-1252' : detected;
  return new TextDecoder(label).decode(bytes).replace(/^\uFEFF/, '');
}
