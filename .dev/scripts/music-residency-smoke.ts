/**
 * Music residency smoke (slice 34): locations model, resolver,
 * manifest diff, usage and procedure presence. Pure — no DB/network.
 */
import { diffClientManifest } from '../../packages/client/src/lib/diff-client-manifest';
import { locationsForTrack } from '../../packages/client/src/lib/locations-for-track';
import { normalizeManifest } from '../../packages/client/src/lib/normalize-manifest';
import { residencyUsage } from '../../packages/client/src/lib/residency-usage';
import { resolvePlaybackLocation } from '../../packages/client/src/lib/resolve-playback-location';
import { musicResidencyProcedures } from '../../packages/server/src/music-residency';

let failures = 0;
function check(name: string, ok: boolean) {
  if (!ok) {
    failures += 1;
    console.error(`FAIL ${name}`);
  }
}

const track = {
  id: 1,
  residency: 'server',
  location: '/objects/a.flac',
  source: 'upload',
  format: 'flac',
  sizeBytes: 1000,
  previewUrl: null,
  externalRefs: [
    {
      provider: 'dockflow-location',
      id: 'laptop',
      url: 'Music/a.flac',
      location: { kind: 'client', deviceId: 'laptop', availability: 'available' },
    },
  ],
};
const locations = locationsForTrack(track);
check('two copies', locations.length === 2);
check(
  'same-device resolver',
  resolvePlaybackLocation(locations, { deviceId: 'laptop' }).winner?.id === 'laptop',
);
check(
  'other-device falls back to server',
  resolvePlaybackLocation(locations, { deviceId: 'phone' }).winner?.id === 'primary',
);
const diff = diffClientManifest(
  normalizeManifest([{ relPath: 'a.flac', sizeBytes: 1, mtimeMs: 1 }]),
  normalizeManifest([
    { relPath: 'a.flac', sizeBytes: 2, mtimeMs: 1 },
    { relPath: 'b.mp3', sizeBytes: 3, mtimeMs: 2 },
  ]),
);
check('manifest diff', diff.changed.length === 1 && diff.added.length === 1);
check('usage quota', residencyUsage([track], 500).overQuota === true);
for (const name of [
  'residencyCatalogue',
  'residencySummary',
  'trackLocations',
  'resolvePlayback',
  'setPreferredLocation',
  'addTrackLocation',
  'removeTrackLocation',
  'clientManifestDiff',
] as const)
  check(`procedure ${name}`, name in musicResidencyProcedures);

if (failures) process.exit(1);
console.log('music residency smoke: all ok');
