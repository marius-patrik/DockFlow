import type { MusicQueueItem } from '@dockflow/plugin-music/functions/music-queue';
import {
  buildContextQueue,
  insertQueuedItems,
  queueSummary,
  queueTiming,
} from '@dockflow/plugin-music/functions/music-queue-depth';
import { musicQueueDepthProcedures } from '../../packages/server/src/music-queue-depth';

const item = (id: number): MusicQueueItem => ({
  trackId: id,
  title: `T${id}`,
  artist: 'A',
  artworkUrl: null,
  url: null,
  durationMs: 60_000,
});
let queue = buildContextQueue([item(1), item(2)], { kind: 'album', label: 'X' });
queue = insertQueuedItems(queue, [item(9)], 'next');
if (queue.items.map((entry) => entry.trackId).join(',') !== '1,9,2')
  throw new Error('context-aware insert failed');
if (queueSummary(queue).nextSource !== 'queued') throw new Error('summary failed');
if (queueTiming(queue, { nowMs: 0 }).endsAtMs !== 180_000) throw new Error('timing failed');
for (const name of ['queueContextBuild', 'queueInsert', 'queueClearQueued', 'queueTiming'])
  if (!(name in musicQueueDepthProcedures)) throw new Error(`missing procedure ${name}`);
console.log('music-queue-depth-smoke: all ok');
