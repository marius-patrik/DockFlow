import { downloadEligibility } from '../../packages/client/src/lib/download-eligibility';
import { REMOTE_SOURCES } from '../../packages/client/src/lib/music-remote-sources';
import { parseArchiveItem } from '../../packages/client/src/lib/parse-archive-item';
import { parseArchiveSearch } from '../../packages/client/src/lib/parse-archive-search';
import { parseAudiusTracks } from '../../packages/client/src/lib/parse-audius-tracks';
import { unifyRemoteResults } from '../../packages/client/src/lib/unify-remote-results';
import {
  musicRemoteSourceProcedures,
  remoteSourceStatus,
} from '../../packages/server/src/music-remote-sources';

let failures = 0;
function check(name: string, condition: boolean) {
  console.log(`${condition ? 'ok' : 'FAIL'} ${name}`);
  if (!condition) failures += 1;
}

check('registry has 3 catalogue + 3 link-out', REMOTE_SOURCES.length === 6);
const status = remoteSourceStatus();
check(
  'jamendo status honest',
  status.find((s) => s.id === 'jamendo')?.status ===
    (process.env.JAMENDO_CLIENT_ID ? 'ready' : 'needs-key'),
);
check('archive ready', status.find((s) => s.id === 'internet-archive')?.status === 'ready');
check(
  'procedures present (auto-MCP)',
  ['remoteSources', 'remoteSearch', 'remoteBrowse', 'remoteResolve', 'remoteDownload'].every(
    (name) => name in musicRemoteSourceProcedures,
  ),
);

const archive = parseArchiveSearch({
  response: {
    docs: [
      {
        identifier: 'item-1',
        title: 'Song',
        creator: 'Artist',
        licenseurl: 'https://creativecommons.org/licenses/by/4.0/',
      },
    ],
  },
});
check('archive search parses + badge', archive[0]?.licenceBadge === 'CC BY 4.0');
const files = parseArchiveItem(
  {
    metadata: {
      title: 'Song',
      creator: 'Artist',
      licenseurl: 'https://creativecommons.org/licenses/by/4.0/',
    },
    files: [{ name: 'song.mp3', length: '120' }],
  },
  'item-1',
);
check(
  'archive file stream + download allowed',
  Boolean(files[0]?.streamUrl) && downloadEligibility(files[0]!).allowed,
);
const audius = parseAudiusTracks({ data: [{ id: 'x', title: 'Song', user: { name: 'Artist' } }] });
check('unify dedupes', unifyRemoteResults([archive, audius], 'song').length === 1);
check(
  'unstated licence blocked',
  !downloadEligibility({ licence: '', downloadable: false, streamUrl: 'https://x/y.mp3' }).allowed,
);

if (failures) process.exit(1);
console.log('music remote sources smoke: all ok');
