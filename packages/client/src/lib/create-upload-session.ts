import type { ChunkedUploadPlan, UploadSession } from './music-upload';

export function createUploadSession(plan: ChunkedUploadPlan): UploadSession {
  return {
    state: plan.deduped ? 'complete' : 'planned',
    plan,
    ackedIndexes: [],
    failure: null,
  };
}
