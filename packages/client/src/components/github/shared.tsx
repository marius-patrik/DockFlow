export interface GitHubUserRef {
  login: string;
  avatarUrl: string;
}

/** Saved replies persist locally; GitHub exposes no saved-replies API. */
export const SAVED_REPLIES_KEY = 'dockflow-github-saved-replies-v1';

export const selectClassName =
  'h-7 rounded-md border border-input bg-background px-1.5 text-xs text-foreground';
