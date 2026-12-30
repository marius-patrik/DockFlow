import { factorySuffix } from './factory-suffix';

export function makeWorkspace(ownerId: string, kind: 'personal' | 'shared' = 'shared') {
  const suffix = factorySuffix('ws');
  return { ownerId, name: `Workspace ${suffix}`, slug: suffix, kind };
}
