import { DEFAULT_SOCIAL_PRIVACY, type SocialPrivacy } from './music-social';

/** Normalise stored/partial privacy settings; unknown shapes get defaults. */
export function parseSocialPrivacy(value: unknown): SocialPrivacy {
  if (!value || typeof value !== 'object') return { ...DEFAULT_SOCIAL_PRIVACY };
  const raw = value as Record<string, unknown>;
  return {
    profilePublic: raw.profilePublic === true,
    showTopArtists: raw.showTopArtists === true,
    showRecentPlays: raw.showRecentPlays === true,
    showPublicPlaylists: raw.showPublicPlaylists === true,
    bio: typeof raw.bio === 'string' ? raw.bio.slice(0, 280) : '',
  };
}
