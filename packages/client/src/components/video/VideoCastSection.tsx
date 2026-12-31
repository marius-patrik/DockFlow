/**
 * Video slice 20 (parity §24): SSDP discovery, DLNA renderer picker +
 * transport, tokenised DLNA media-server share, Chromecast/AirPlay
 * browser pickers with honest status. Discovered renderers persist to
 * localStorage so the global toolbar Cast submenu can offer them; the
 * toolbar dispatches `dockflow-video-cast` and this section casts the
 * current file with the auto (fallback-transcode) profile.
 */

export interface CachedRenderer {
  descriptionUrl: string;
  friendlyName: string | null;
  canRender: boolean;
  canBrowse: boolean;
}

export const RENDERERS_KEY = 'dockflow.video.renderers';

export type ProfileId = 'auto' | 'original' | '1080p' | '720p' | '480p' | 'audio';
