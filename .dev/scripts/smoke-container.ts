/** Run the smoke suite inside the app container (PLAN row 44).
 * DATABASE_URL and BETTER_AUTH_SECRET come from the environment (CI
 * service values); a 127.0.0.1 database host is rewritten to
 * host.docker.internal so the container reaches the host Postgres.
 * --dry-run prints the docker commands without running them. */
import { spawnSync } from 'node:child_process';
import { buildSmokeContainerCommands } from './smoke-container/build-smoke-container-commands';

const databaseUrl = (process.env.DATABASE_URL ?? '').replace(
  '@127.0.0.1:',
  '@host.docker.internal:',
);
const authSecret = process.env.BETTER_AUTH_SECRET ?? '';
if (!databaseUrl || !authSecret) {
  console.error('smoke-container: DATABASE_URL and BETTER_AUTH_SECRET must be set');
  process.exit(1);
}
const commands = buildSmokeContainerCommands({
  image: process.env.DOCKFLOW_SMOKE_IMAGE ?? 'dockflow-smoke:local',
  databaseUrl,
  authSecret,
});
for (const command of commands) {
  console.log(`$ ${command.join(' ')}`);
  if (process.argv.includes('--dry-run')) continue;
  const run = spawnSync(command[0] ?? 'docker', command.slice(1), { stdio: 'inherit' });
  if (run.status !== 0) process.exit(run.status ?? 1);
}
