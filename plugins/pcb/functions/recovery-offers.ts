import { autosavePath } from './autosave-path';
import type { RecoveryOffer } from './project-lifecycle';

/** Crash recovery: offer the autosave when it beats the saved file. */
export function recoveryOffers(
  documents: Array<{
    path: string;
    savedAt?: number | undefined;
    autosaveAt?: number | undefined;
    autosaveHash?: string | undefined;
    savedHash?: string | undefined;
  }>,
): RecoveryOffer[] {
  return documents
    .filter((doc) => doc.autosaveAt !== undefined)
    .map((doc) => {
      const newer = (doc.autosaveAt ?? 0) > (doc.savedAt ?? 0);
      const differs =
        doc.autosaveHash !== undefined &&
        doc.savedHash !== undefined &&
        doc.autosaveHash !== doc.savedHash;
      const offer = newer && differs;
      return {
        path: doc.path,
        autosavePath: autosavePath(doc.path),
        offer,
        reason: offer
          ? 'autosave is newer than the saved file and content differs'
          : newer
            ? 'autosave matches the saved file'
            : 'saved file is newer than the autosave',
      };
    });
}
