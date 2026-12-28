import { existsSync } from 'node:fs';
import path from 'node:path';

/**
 * Assistant mailbox location. Env wins; a legacy mailbox beside the
 * workspace (repo at <workspace>/projects/dockflow) keeps working
 * where it exists; otherwise inside the repo's data dir — writable
 * on every host, never an assumed repo depth (on a shallow Windows
 * checkout ../../ resolved to C:\Users\assistant-bridge -> EPERM).
 */
export function assistantBridgeDir(
  root: string = process.cwd(),
  env: Record<string, string | undefined> = process.env,
  exists: (candidate: string) => boolean = existsSync,
): string {
  const configured = env.ASSISTANT_BRIDGE_DIR ?? env.PERCY_BRIDGE_DIR;
  if (configured) return configured;
  const legacy = path.resolve(root, '..', '..', 'assistant-bridge');
  if (exists(path.join(legacy, 'inbox'))) return legacy;
  return path.join(root, 'data', 'assistant-bridge');
}
