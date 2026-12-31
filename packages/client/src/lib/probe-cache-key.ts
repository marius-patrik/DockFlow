import { pipelineHash } from './pipeline-hash';
import type { ProbeCacheStamp } from './video-pipeline';

export function probeCacheKey(stamp: ProbeCacheStamp): string {
  return `${pipelineHash(stamp.path)}-${stamp.sizeBytes}-${Math.round(stamp.mtimeMs)}`;
}
