export type GistFilter = 'own' | 'starred';

export interface FileDraft {
  key: string;
  filename: string;
  content: string;
  /** Filename as stored on GitHub; null for a file added in this edit. */
  original: string | null;
  removed: boolean;
}
