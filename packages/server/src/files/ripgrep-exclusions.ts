import { WORKSPACE_ROOT } from '../workspace-path';

export function ripgrepExclusions(root: string): string[] {
  return [
    '-g',
    '!node_modules',
    '-g',
    '!.git',
    '-g',
    '!.postgres-data',
    // data/ is app-internal only in the Dockflow root.
    ...(root === WORKSPACE_ROOT ? ['-g', '!/data/**'] : []),
    '-g',
    '!dist',
    '-g',
    '!.venv*',
    '-g',
    '!.env',
    // Note: no '.env.example' whitelist glob — in ripgrep a positive glob
    // restricts results to only matching files. Search therefore skips
    // .env.example too; it remains readable via files.read.
    '-g',
    '!.env.*',
  ];
}
