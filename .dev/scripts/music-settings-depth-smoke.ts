/**
 * Music slice 27 smoke: library-root validation, track columns,
 * autoplay ranking/gates, scan-due decision, and procedure presence
 * in the router composition (auto-MCP source).
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { autoplayPlan } from '../../packages/client/src/lib/autoplay-plan';
import { MUSIC_COMMANDS } from '../../packages/client/src/lib/music-shell';
import { parseLibraryRoots } from '../../packages/client/src/lib/parse-library-roots';
import { parseTrackColumns } from '../../packages/client/src/lib/parse-track-columns';
import { rankSimilarTracks } from '../../packages/client/src/lib/rank-similar-tracks';
import { scanDue } from '../../packages/client/src/lib/scan-due';
import { trackColumnLine } from '../../packages/client/src/lib/track-column-line';
import { validateLibraryRootPath } from '../../packages/client/src/lib/validate-library-root-path';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

check('root relative ok', validateLibraryRootPath('music/rock').ok);
check('root absolute refused', !validateLibraryRootPath('/etc/music').ok);
check('root traversal refused', !validateLibraryRootPath('../music').ok);
check('root internal refused', !validateLibraryRootPath('data/music').ok);
check('roots parse dedupes', parseLibraryRoots('[{"path":"music"},{"path":"music"}]').length === 1);
check(
  'scan due with roots + interval',
  scanDue({ lastScanMs: null, intervalHours: 24, nowMs: 0, enabledRoots: 1 }),
);
check(
  'scan not due without roots',
  !scanDue({ lastScanMs: null, intervalHours: 24, nowMs: 0, enabledRoots: 0 }),
);
const line = trackColumnLine(
  { artist: 'Yzomandias', genre: 'rap', durationMs: 1000 },
  parseTrackColumns(''),
  () => '0:01',
);
check('column line stock order', line === 'Yzomandias · 0:01 · rap', line);
const ranked = rankSimilarTracks(
  [{ id: 1, title: 'Seed', artist: 'Yzomandias', genre: 'rap' }],
  [
    { id: 2, title: 'Close', artist: 'Yzomandias', genre: 'rap' },
    { id: 3, title: 'Far', artist: 'Other', genre: 'jazz' },
  ],
  { limit: 10 },
);
check('autoplay ranks same artist first', ranked[0]?.track.id === 2);
check(
  'autoplay gate repeat off only',
  autoplayPlan({ enabled: true, repeat: 'off', auto: true, queueLength: 2 }) &&
    !autoplayPlan({ enabled: true, repeat: 'all', auto: true, queueLength: 2 }),
);
check(
  'music keybindings catalogue complete',
  MUSIC_COMMANDS.length === 14 &&
    MUSIC_COMMANDS.every((command) => command.defaultBinding.startsWith('mod+alt+')),
  `${MUSIC_COMMANDS.length} commands`,
);

const router = await readFile(join(process.cwd(), 'packages/server/src/music.ts'), 'utf8');
check('router composes settings-depth procedures', router.includes('musicSettingsDepthProcedures'));
const server = await readFile(
  join(process.cwd(), 'packages/server/src/music-settings-depth.ts'),
  'utf8',
);
check('libraryRootStatus host-gated', /libraryRootStatus: hostProcedure/.test(server));
check('autoplaySimilar procedure present', server.includes('autoplaySimilar: protectedProcedure'));
const settings = await readFile(join(process.cwd(), 'settings.yaml'), 'utf8');
check(
  'settings fields present',
  settings.includes('key: music.libraryRoots') && settings.includes('key: music.trackColumns'),
);

if (failures > 0) {
  console.error(`${failures} failure(s)`);
  process.exit(1);
}
console.log('music settings depth smoke: all ok');
