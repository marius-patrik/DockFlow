import { isLosslessFormat as catalogueIsLosslessFormat } from '@dockflow/lib/music-formats';

export function isLosslessFormat(format: string | null | undefined): boolean {
  if (!format) return false;
  return format
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .some((part) => catalogueIsLosslessFormat(part));
}
