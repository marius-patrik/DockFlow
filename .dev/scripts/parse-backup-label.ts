export function parseBackupLabel(text: string): {
  startWalFile: string | null;
  label: string | null;
} {
  const wal = text.match(/^START WAL LOCATION: .*\(file ([0-9A-F]{24})\)/m);
  const label = text.match(/^LABEL: (.+)$/m);
  return { startWalFile: wal?.[1] ?? null, label: label?.[1]?.trim() ?? null };
}
