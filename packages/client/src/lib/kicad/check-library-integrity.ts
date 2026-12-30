import type { LibraryIntegrityIssue, LibraryTableEntry } from './library-manager';

export function checkLibraryIntegrity(
  entries: LibraryTableEntry[],
  availableUris?: string[],
): LibraryIntegrityIssue[] {
  const issues: LibraryIntegrityIssue[] = [];
  const seen = new Map<string, number>();
  for (const entry of entries) {
    const key = `${entry.scope}:${entry.kind}:${entry.nickname}`;
    seen.set(key, (seen.get(key) ?? 0) + 1);
    if (!entry.nickname.trim()) {
      issues.push({ severity: 'error', nickname: '', message: 'Library nickname is empty' });
    }
    if (/[:/\\]/.test(entry.nickname)) {
      issues.push({
        severity: 'error',
        nickname: entry.nickname,
        message: 'Nickname must not contain : / or \\ (libId separator)',
      });
    }
    if (!entry.uri.trim()) {
      issues.push({
        severity: 'error',
        nickname: entry.nickname,
        message: 'Library URI is empty',
      });
    } else if (availableUris && !availableUris.includes(entry.uri) && !entry.uri.includes('${')) {
      issues.push({
        severity: 'warning',
        nickname: entry.nickname,
        message: `Library file not found: ${entry.uri}`,
      });
    }
    if (entry.kind === 'symbol' && /\.pretty(\/|$)/.test(entry.uri)) {
      issues.push({
        severity: 'warning',
        nickname: entry.nickname,
        message: 'Symbol library URI points at a .pretty footprint directory',
      });
    }
    if (entry.kind === 'footprint' && /\.kicad_sym$/i.test(entry.uri)) {
      issues.push({
        severity: 'warning',
        nickname: entry.nickname,
        message: 'Footprint library URI points at a .kicad_sym symbol file',
      });
    }
  }
  for (const [key, count] of seen) {
    if (count > 1) {
      issues.push({
        severity: 'error',
        nickname: key.split(':').pop() ?? key,
        message: `Duplicate nickname in the same table (${count} entries)`,
      });
    }
  }
  return issues;
}
