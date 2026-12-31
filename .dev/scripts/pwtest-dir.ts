import { homedir } from 'node:os';
import path from 'node:path';

export function pwtestDir(): string {
  return process.env.DOCKFLOW_PWTEST ?? path.join(homedir(), 'workspace/tools/pwtest');
}
