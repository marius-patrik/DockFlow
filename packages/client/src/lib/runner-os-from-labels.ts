import type { RunnerOs } from '@dockflow/lib/github-actions';

export function runnerOsFromLabels(labels: string[]): RunnerOs {
  const joined = labels.join(' ').toLowerCase();
  if (joined.includes('self-hosted')) return 'self-hosted';
  if (joined.includes('macos') || joined.includes('mac-os')) return 'macos';
  if (joined.includes('windows')) return 'windows';
  if (joined.includes('ubuntu') || joined.includes('linux')) return 'linux';
  return 'other';
}
