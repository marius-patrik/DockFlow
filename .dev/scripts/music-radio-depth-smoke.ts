import { buildRadioQueue } from '../../packages/client/src/lib/build-radio-queue';
import { planStreamRecording } from '../../packages/client/src/lib/plan-stream-recording';
import { musicRadioDepthProcedures } from '../../packages/server/src/music-radio-depth';

const picks = buildRadioQueue(
  [
    {
      id: 1,
      title: 'A',
      artist: 'X',
      genre: 'jazz',
      bpm: 80,
      energy: 0.3,
      rating: 5,
      favourite: true,
      artworkUrl: null,
    },
  ],
  'mood',
  'chill',
);
if (picks[0]?.id !== 1) throw new Error('radio pick failed');
if (
  !planStreamRecording({
    stationName: 'S',
    streamUrl: 'https://x/s',
    startsAt: '2026-12-28T10:00:00Z',
    durationMin: 30,
  }).ok
)
  throw new Error('recording plan failed');
for (const name of ['radioSeeded', 'radioNowPlayingArtwork', 'radioRecordingPlan'])
  if (!(name in musicRadioDepthProcedures)) throw new Error(`missing procedure ${name}`);
console.log('music-radio-depth-smoke: all ok');
