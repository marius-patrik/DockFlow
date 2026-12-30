import type { CadDesign } from '../cad-types';
import { cadStableStringify } from './cad-stable-stringify';

/** Content hash of a design, ignoring snapshot metadata so a version
 * snapshot hashes exactly like the design it was taken from. */
export function cadDesignContentHash(design: CadDesign): string {
  const { versionInfo: _ignored, ...content } = design;
  const text = cadStableStringify(content);
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}
