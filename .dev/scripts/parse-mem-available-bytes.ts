/** MemAvailable (kB in /proc/meminfo) as bytes; null when absent. */
export function parseMemAvailableBytes(meminfo: string): number | null {
  const match = /^MemAvailable:\s+(\d+)\s+kB$/m.exec(meminfo);
  return match ? Number(match[1]) * 1024 : null;
}
