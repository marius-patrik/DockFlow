/**
 * One searchable help result (UX phase 21, §16): shipped help content
 * plus where selecting it lands. `section` is a Help centre section
 * id, or `shortcuts` for the keyboard cheat sheet; contextual topics
 * also carry the panel whose explanation they open.
 */
export interface HelpSearchEntry {
  id: string;
  title: string;
  body: string;
  /** Extra searchable words (English synonyms in every locale). */
  keywords: string;
  section: 'context' | 'tour' | 'setup' | 'whats-new' | 'about' | 'report' | 'shortcuts' | 'docs';
  panelId?: string;
}
