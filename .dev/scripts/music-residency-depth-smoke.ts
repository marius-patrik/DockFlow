import {
  clientSourceCapability,
  copyMovePlan,
  planClientManifestSync,
} from '@dockflow/plugin-music/functions/music-residency-depth';
import { musicResidencyDepthProcedures } from '../../packages/server/src/music-residency-depth';

if (
  clientSourceCapability({ hasDirectoryPicker: true, hasIndexedDb: true }).mode !==
  'file-system-access'
)
  throw new Error('capability failed');
const plan = planClientManifestSync(
  [{ relPath: 'A/Gone.mp3', sizeBytes: 1, mtimeMs: 1 }],
  [{ relPath: 'A/New.mp3', sizeBytes: 1, mtimeMs: 1 }],
);
if (plan.register.length !== 1 || plan.markMissing.length !== 1)
  throw new Error('sync plan failed');
if (!copyMovePlan({ fromKind: 'client', toKind: 'server' }).allowed)
  throw new Error('copy plan failed');
for (const name of [
  'residencyDepthCatalogue',
  'clientSourceCapability',
  'clientSourceSync',
  'deviceSources',
  'residencyRecovery',
  'copyMovePlan',
  'deleteCopyPlan',
])
  if (!(name in musicResidencyDepthProcedures)) throw new Error(`missing procedure ${name}`);
console.log('music-residency-depth-smoke: all ok');
