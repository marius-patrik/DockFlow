/**
 * Music playlist depth smoke (slice 37): details model, folders,
 * page, enhance/radio, edits, trash/history and procedure presence.
 * Pure — no DB.
 */

import { enhanceSuggestions } from '../../packages/client/src/lib/enhance-suggestions';
import { emptyPlaylistDetails } from '../../packages/client/src/lib/music-playlist-depth';
import { normalizePlaylistDetails } from '../../packages/client/src/lib/normalize-playlist-details';
import { playlistFolderTree } from '../../packages/client/src/lib/playlist-folder-tree';
import { playlistPage } from '../../packages/client/src/lib/playlist-page';
import { trashState } from '../../packages/client/src/lib/trash-state';
import { musicPlaylistDepthProcedures } from '../../packages/server/src/music-playlist-depth';

let failures = 0;
function check(name: string, ok: boolean) {
  if (!ok) {
    failures += 1;
    console.error(`FAIL ${name}`);
  }
}

const seed = {
  id: 1,
  title: 'Seed',
  artist: 'Yzomandias',
  album: 'Album',
  durationMs: 1000,
  artworkUrl: 'https://x/1.jpg',
  format: 'flac',
  genre: 'Hip hop',
  year: 2020,
  rating: 5,
  favourite: true,
};
const mate = { ...seed, id: 2, title: 'Mate' };

check('junk details', normalizePlaylistDetails(42).visibility === 'private');
check(
  'folder tree',
  playlistFolderTree([{ id: 1, details: { ...emptyPlaylistDetails, folder: 'Rock/Slovak' } }])
    .folders[0]?.children[0]?.playlistIds[0] === 1,
);
check('page collage', playlistPage(emptyPlaylistDetails, [seed]).collageUrls.length === 1);
check('enhance', enhanceSuggestions([seed, mate], [1])[0]?.trackId === 2);
check(
  'trash',
  trashState({ ...emptyPlaylistDetails, deletedAt: new Date().toISOString() }).daysLeft === 30,
);
for (const name of [
  'playlistPage',
  'playlistFolders',
  'updatePlaylistDetails',
  'addToPlaylistSelection',
  'removePlaylistPositions',
  'movePlaylistPositions',
  'sortPlaylist',
  'undoPlaylistSort',
  'enhancePlaylist',
  'playlistRadio',
  'trashPlaylist',
  'restorePlaylist',
  'purgePlaylist',
  'trashedPlaylists',
  'playlistHistory',
  'restorePlaylistVersion',
  'setPlaylistCollaborators',
  'collaborativePlaylists',
] as const) {
  check(`procedure ${name}`, name in musicPlaylistDepthProcedures);
}

if (failures) process.exit(1);
console.log('music playlist depth smoke ok');
