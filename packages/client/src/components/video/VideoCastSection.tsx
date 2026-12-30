export interface CachedRenderer {
  descriptionUrl: string;
  friendlyName: string | null;
  canRender: boolean;
  canBrowse: boolean;
}

export const RENDERERS_KEY = 'dockflow.video.renderers';

export type ProfileId = 'auto' | 'original' | '1080p' | '720p' | '480p' | 'audio';
