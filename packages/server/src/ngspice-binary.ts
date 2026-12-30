import { existsSync } from 'node:fs';
import { resolveTool } from './resolve-tool';

export function ngspiceBinary(): string {
  const resolved = resolveTool(['ngspice', 'usr', 'bin', 'ngspice'], process.env.DOCKFLOW_NGSPICE);
  return existsSync(resolved)
    ? resolved
    : existsSync('/usr/bin/ngspice')
      ? '/usr/bin/ngspice'
      : 'ngspice';
}
