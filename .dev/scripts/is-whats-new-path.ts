import { WHATS_NEW_PATH } from './merge-artefacts';

/** Entries live in part files under whats-new/ since the god-file split;
 * whats-new.ts only spreads them. Both are checked. */
export const isWhatsNewPath = (relPath: string) =>
  relPath === WHATS_NEW_PATH ||
  relPath.endsWith(`/${WHATS_NEW_PATH}`) ||
  /(^|\/)src\/lib\/help\/whats-new\/part-\d+\.ts$/.test(relPath);
