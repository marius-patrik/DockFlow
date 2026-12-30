import { readFileSync } from 'node:fs';
import os from 'node:os';
import type { LoadSample } from './load-aware';
import { parseMemAvailableBytes } from './parse-mem-available-bytes';

export function readLoadSample(): LoadSample {
  const [load1 = 0, load5 = 0, load15 = 0] = os.loadavg();
  let availableMemBytes = os.freemem();
  try {
    availableMemBytes =
      parseMemAvailableBytes(readFileSync('/proc/meminfo', 'utf8')) ?? availableMemBytes;
  } catch {
    /* not Linux / no procfs: freemem fallback stands */
  }
  return {
    load1,
    load5,
    load15,
    cpuCount: os.cpus().length || 1,
    totalMemBytes: os.totalmem(),
    availableMemBytes,
  };
}
