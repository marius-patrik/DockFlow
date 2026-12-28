export type WhatsNewTarget =
  | { kind: 'panel'; panelId: string }
  | { kind: 'settings'; sectionId: string; fieldKey: string }
  | { kind: 'help'; section: string };

export interface WhatsNewEntry {
  date: string;
  title: string;
  surface: string;
  /** Deep link to the changed surface (UX phase 18); absent = no openable home. */
  target?: WhatsNewTarget;
}

import { WHATS_NEW_PART as part01 } from './whats-new/part-01';
import { WHATS_NEW_PART as part02 } from './whats-new/part-02';
import { WHATS_NEW_PART as part03 } from './whats-new/part-03';
import { WHATS_NEW_PART as part04 } from './whats-new/part-04';

/** Newest first. Each entry names the surface it changed (§16 P1). Split into part files under ./whats-new/ so no single file is a god-file. */
export const WHATS_NEW: WhatsNewEntry[] = [...part01, ...part02, ...part03, ...part04];
