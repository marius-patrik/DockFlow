import { factorySuffix } from './factory-suffix';

export function makeTrack(userId: string, workspaceId: string) {
  const suffix = factorySuffix('track');
  return {
    userId,
    workspaceId,
    title: `Track ${suffix}`,
    artist: 'Factory Artist',
    source: 'catalogue' as const,
    residency: 'remote' as const,
  };
}
