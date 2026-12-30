import { mkdir } from 'node:fs/promises';
import { bridgePaths } from './assistant-bridge-paths';

export async function ensureBridgeDirs(): Promise<ReturnType<typeof bridgePaths>> {
  const dirs = bridgePaths();
  await mkdir(dirs.inbox, { recursive: true });
  await mkdir(dirs.outbox, { recursive: true });
  await mkdir(dirs.processed, { recursive: true });
  return dirs;
}
