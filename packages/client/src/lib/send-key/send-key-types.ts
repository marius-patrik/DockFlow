/** How Enter behaves in a agent composer (Settings → Agent). */
export type SendKeyMode = 'enter' | 'mod-enter';

/** What a keydown in the composer should do. */
export type ComposerEnterDecision = 'send' | 'newline' | 'ignore';

/** The slice of a keyboard event the decision needs. */
export interface ComposerKeyEvent {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  isComposing: boolean;
}
