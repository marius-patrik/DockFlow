import {
  type MetadataFieldMap,
  normalizeExtendedMetadata,
} from '@dockflow/plugin-music/functions/music-metadata-depth/index';
import type { probeAudio } from './probe-audio';

export type ProbeResult = NonNullable<Awaited<ReturnType<typeof probeAudio>>>;
