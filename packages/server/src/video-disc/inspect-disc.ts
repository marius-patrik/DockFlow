import type { DiscInspection } from '@dockflow/client/lib/video-disc';
import { loadDiscNavigation } from './load-disc-navigation';

export async function inspectDisc(
  abs: string,
): Promise<DiscInspection & { source: 'folder' | 'iso' | 'cue' }> {
  const { source } = await loadDiscNavigation(abs);
  return source.inspection;
}
