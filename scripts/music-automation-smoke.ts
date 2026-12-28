/**
 * Music slice 23 smoke: natural-language smart playlists, webhook
 * delivery with HMAC signature to a loopback receiver, MCP gating,
 * resources/prompts registration and procedure presence.
 */
import { createHmac } from 'node:crypto';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  MUSIC_MCP_PROMPTS,
  MUSIC_MCP_RESOURCES,
  parseSmartPlaylistRequest,
} from '../src/lib/music-automation';
import { evaluateSmartPlaylist } from '../src/lib/music-smart-playlist';
import { classifyTool } from '../src/server/mcp/classify-tool';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

const parsed = parseSmartPlaylistRequest('obľúbené skladby, nehrané za posledných 90 dní, top 10');
check('slovak NL parse', parsed.rules.limit === 10 && parsed.rules.rules.length === 2);
const fixture = [
  {
    id: 1,
    title: 'Old Favourite',
    artist: 'A',
    album: '',
    favourite: true,
    durationMs: 180000,
    artworkUrl: null,
    residency: 'local',
    format: 'flac',
    sizeBytes: null,
    plays: 5,
    lastPlayedAt: new Date(Date.now() - 200 * 86_400_000),
    createdAt: new Date(),
  },
  {
    id: 2,
    title: 'Recent Favourite',
    artist: 'B',
    album: '',
    favourite: true,
    durationMs: 180000,
    artworkUrl: null,
    residency: 'local',
    format: 'flac',
    sizeBytes: null,
    plays: 9,
    lastPlayedAt: new Date(),
    createdAt: new Date(),
  },
];
const matched = evaluateSmartPlaylist(fixture, parsed.rules);
check('NL rules evaluate', matched.length === 1 && matched[0]?.id === 1);

check('tag write-back gated', classifyTool('music.updateTrackMetadata', 'mutation') === 'gated');
check('playback ungated write', classifyTool('music.playTracks', 'mutation') === 'write');
check('resources catalogue', MUSIC_MCP_RESOURCES.length === 3);
check('prompts catalogue', MUSIC_MCP_PROMPTS.length === 3);

const mcpSource = await readFile(
  join(import.meta.dir, '../src/server/mcp/create-mcp-server.ts'),
  'utf8',
);
for (const resource of MUSIC_MCP_RESOURCES) {
  check(`resource registered ${resource.uri}`, mcpSource.includes(resource.uri));
}
for (const prompt of MUSIC_MCP_PROMPTS) {
  check(`prompt registered ${prompt.name}`, mcpSource.includes(`'${prompt.name}'`));
}

const { musicAutomationProcedures, emitMusicAutomationEvent } = await import(
  '../src/server/music-automation'
);
for (const name of [
  'nowPlaying',
  'playbackControl',
  'playTracks',
  'smartPlaylistFromText',
  'automationHooks',
  'createAutomationHook',
  'deleteAutomationHook',
  'testAutomationHook',
  'automationEvents',
]) {
  check(`procedure ${name}`, name in musicAutomationProcedures);
}

// Webhook delivery against a loopback receiver in a scratch cwd, so
// the per-account state file lands outside the repo.
const scratch = await mkdtemp(join(tmpdir(), 'dockflow-music-automation-'));
process.chdir(scratch);
const inbox: {
  received: { body: string; signature: string | null; event: string | null } | null;
} = { received: null };
const server = Bun.serve({
  port: 0,
  async fetch(request) {
    inbox.received = {
      body: await request.text(),
      signature: request.headers.get('x-dockflow-signature'),
      event: request.headers.get('x-dockflow-event'),
    };
    return new Response('ok');
  },
});
const secret = 'smoke-secret';
await mkdir(join(scratch, 'data/music/automation'), { recursive: true });
await writeFile(
  join(scratch, 'data/music/automation/smoke-user.json'),
  JSON.stringify({
    hooks: [
      {
        id: 'hook-1',
        name: 'Smoke',
        url: `http://127.0.0.1:${server.port}/hook`,
        events: ['track.change'],
        secret,
        createdAt: new Date().toISOString(),
      },
    ],
    events: [],
    deliveries: [],
  }),
);
emitMusicAutomationEvent('smoke-user', 'track.change', {
  title: 'Co Ty Oči??',
  artist: 'Yzomandias',
});
for (let attempt = 0; attempt < 50 && !inbox.received; attempt++) {
  await Bun.sleep(100);
}
check('webhook delivered', inbox.received !== null);
const delivered = inbox.received;
if (delivered) {
  const expected = `sha256=${createHmac('sha256', secret).update(delivered.body).digest('hex')}`;
  check('webhook signature', delivered.signature === expected);
  check('webhook event header', delivered.event === 'track.change');
  const payload = JSON.parse(delivered.body) as { data?: { title?: string } };
  check('webhook payload', payload.data?.title === 'Co Ty Oči??');
}
await Bun.sleep(300);
const state = JSON.parse(
  await readFile(join(scratch, 'data/music/automation/smoke-user.json'), 'utf8'),
) as { deliveries: Array<{ status: string }> };
check('delivery recorded', state.deliveries[0]?.status === 'delivered');
server.stop(true);

console.log(failures ? `${failures} failure(s)` : 'all ok');
process.exit(failures ? 1 : 0);
    durationMs: null,
    durationMs: null,
let received: { body: string; signature: string | null; event: string | null } | null = null;
    received = {
for (let attempt = 0; attempt < 50 && !received; attempt++) {
check('webhook delivered', received !== null);
// Assignment happens inside the server closure, which control-flow
// analysis cannot see — snapshot through the declared type.
const delivered = received as { body: string; signature: string | null; event: string | null } | null;
