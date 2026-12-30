import type { SnapshotFormat } from './video-snapshot';

export function snapshotExtension(format: SnapshotFormat): string {
  return format === 'png' ? 'png' : 'jpg';
}
