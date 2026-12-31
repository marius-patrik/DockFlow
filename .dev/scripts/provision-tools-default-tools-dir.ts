import path from 'node:path';

export function defaultToolsDir(): string {
  if (process.env.DOCKFLOW_TOOLS_DIR) return process.env.DOCKFLOW_TOOLS_DIR;
  const scriptDir = path.dirname(new URL(import.meta.url).pathname);
  // In a checkout this file lives at .dev/scripts/; standalone copies
  // pass --tools-dir (or set DOCKFLOW_TOOLS_DIR) explicitly.
  return scriptDir.endsWith(path.join('.dev', 'scripts'))
    ? path.resolve(scriptDir, '..', '..', 'tools')
    : path.resolve(process.cwd(), 'tools');
}
