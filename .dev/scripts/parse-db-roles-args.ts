import type { DbRolesArgs } from './db-roles';

export function parseDbRolesArgs(argv: string[]): DbRolesArgs {
  let mode: DbRolesArgs['mode'] | null = null;
  let writeEnv = false;
  let envFile = '.env';
  let envFileSeen = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--check' || arg === '--apply' || arg === '--rollback') {
      // Fail closed: a second mode flag must never silently win over
      // the first on a host-provisioning command.
      if (mode !== null) throw new Error('choose exactly one of --check, --apply, --rollback');
      mode = arg.slice(2) as DbRolesArgs['mode'];
    } else if (arg === '--write-env') writeEnv = true;
    else if (arg === '--env-file') {
      const value = argv[i + 1];
      if (!value || value.startsWith('--')) throw new Error('--env-file needs a path');
      if (envFileSeen) throw new Error('--env-file given more than once');
      envFileSeen = true;
      envFile = value;
      i += 1;
    } else if (arg === '--') continue;
    else throw new Error(`unknown argument: ${arg}`);
  }
  const resolvedMode = mode ?? 'check';
  if (writeEnv && resolvedMode === 'check') {
    throw new Error('--write-env only applies to --apply and --rollback');
  }
  return { mode: resolvedMode, writeEnv, envFile };
}
