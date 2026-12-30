import { join } from 'node:path';

/** Runtime worker file, shipped beside the server (package-server
 *  RUNTIME_FILES); candidates cover checkout (packages/server/src/) and the
 *  packaged archive (bundled server.js at the root, cad/ beside it). */
export function kernelScriptCandidates(dir: string = import.meta.dir): string[] {
  return [join(dir, 'cad', 'kernel.py'), join(dir, 'kernel.py')];
}
