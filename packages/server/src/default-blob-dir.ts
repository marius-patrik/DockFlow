import path from 'node:path';

export function defaultBlobDir(env: NodeJS.ProcessEnv = process.env): string {
  if (env.DOCKFLOW_BLOB_DIR) return env.DOCKFLOW_BLOB_DIR;
  return path.resolve(import.meta.dir, '..', '..', '..', 'data', 'blobs');
}
