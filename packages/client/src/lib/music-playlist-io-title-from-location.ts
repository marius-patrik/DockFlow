import { splitArtistTitle } from './music-playlist-io-split-artist-title';

export function titleFromLocation(location: string): { artist: string; title: string } {
  const base = location.split(/[\\/]/).pop() ?? location;
  let name = base.replace(/\.[a-z0-9]{2,5}$/i, '');
  try {
    name = decodeURIComponent(name);
  } catch {
    // keep the raw name
  }
  name = name
    .replace(/^\d{1,3}[\s._-]+/, '')
    .replace(/_/g, ' ')
    .trim();
  return splitArtistTitle(name);
}
