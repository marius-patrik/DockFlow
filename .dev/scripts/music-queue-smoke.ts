/** Music queue ops smoke (slice 2): pure logic, no DB/server. */
import { dedupeQueue } from '../../packages/client/src/lib/dedupe-queue';
import { moveQueueItem } from '../../packages/client/src/lib/move-queue-item';
import {
  emptyQueue,
  type MusicQueueItem,
  type MusicQueueState,
} from '../../packages/client/src/lib/music-queue';
import { nextQueueIndex } from '../../packages/client/src/lib/music-queue-next-queue-index';
import { previousQueueIndex } from '../../packages/client/src/lib/music-queue-previous-queue-index';
import { queueDurationMs } from '../../packages/client/src/lib/queue-duration-ms';
import { removeQueueItem } from '../../packages/client/src/lib/remove-queue-item';
import { shuffleQueue } from '../../packages/client/src/lib/shuffle-queue';

let failures = 0;
function check(name: string, condition: boolean) {
  console.log(`${condition ? 'ok' : 'FAIL'} ${name}`);
  if (!condition) failures += 1;
}

const item = (trackId: number, durationMs = 1000): MusicQueueItem => ({
  trackId,
  title: `Track ${trackId}`,
  artist: 'Artist',
  artworkUrl: null,
  url: null,
  durationMs,
});
const state = (patch: Partial<MusicQueueState> = {}): MusicQueueState => ({
  ...emptyQueue,
  items: [item(1), item(2), item(3)],
  currentIndex: 0,
  ...patch,
});

check('next advances', nextQueueIndex(state()) === 1);
check('next stops at end (repeat off)', nextQueueIndex(state({ currentIndex: 2 })) === -1);
check('next wraps (repeat all)', nextQueueIndex(state({ currentIndex: 2, repeat: 'all' })) === 0);
check(
  'auto repeat-one stays',
  nextQueueIndex(state({ currentIndex: 1, repeat: 'one' }), { auto: true }) === 1,
);
check(
  'manual next ignores repeat-one',
  nextQueueIndex(state({ currentIndex: 1, repeat: 'one' })) === 2,
);
check(
  'shuffle next differs from current',
  nextQueueIndex(state({ shuffle: true }), { random: () => 0 }) !== 0,
);
check('previous', previousQueueIndex(state({ currentIndex: 2 })) === 1);
check('previous wraps (repeat all)', previousQueueIndex(state({ repeat: 'all' })) === 2);
check('empty queue next', nextQueueIndex(emptyQueue) === -1);

const moved = moveQueueItem(state({ currentIndex: 1 }), 0, 2);
check('move reorders', moved.items.map((i) => i.trackId).join() === '2,3,1');
check('move keeps current item', moved.items[moved.currentIndex]?.trackId === 2);
check('move current itself', moveQueueItem(state(), 0, 2).currentIndex === 2);

const removed = removeQueueItem(state({ currentIndex: 2 }), 0);
check('remove shifts current', removed.currentIndex === 1 && removed.items.length === 2);
check('remove current clamps', removeQueueItem(state({ currentIndex: 2 }), 2).currentIndex === 1);

const dup = dedupeQueue({ ...state(), items: [item(1), item(2), item(1)], currentIndex: 1 });
check('dedupe drops later copies', dup.items.map((i) => i.trackId).join() === '1,2');
check('dedupe keeps current', dup.items[dup.currentIndex]?.trackId === 2);

const shuffled = shuffleQueue(state({ currentIndex: 1 }), () => 0.99);
check('shuffle keeps current item', shuffled.items[shuffled.currentIndex]?.trackId === 2);
check('shuffle keeps all items', shuffled.items.length === 3);
check('duration sums', queueDurationMs(state().items) === 3000);

if (failures) process.exit(1);
console.log('music-queue-smoke: all ok');
