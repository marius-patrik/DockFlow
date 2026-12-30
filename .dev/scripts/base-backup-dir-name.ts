export function baseBackupDirName(now: Date): string {
  return `base-${now
    .toISOString()
    .replaceAll(/[-:]/g, '')
    .replace(/\.\d+Z$/, 'Z')}`;
}
