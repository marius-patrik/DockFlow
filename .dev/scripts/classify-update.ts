/**
 * Classify a host update by changed paths so the supervisor only
 * restarts what actually changed: client-only changes apply through
 * Rsbuild HMR with the dev server (and the user's session/page)
 * untouched; API restarts only for server/db/deps; db:push only for
 * schema; dev restart only for bundler config.
 */
export interface UpdateClass {
  clientOnly: boolean;
  apiRestart: boolean;
  dbPush: boolean;
  install: boolean;
  devRestart: boolean;
}

export function classifyUpdate(changedFiles: string[]): UpdateClass {
  const files = changedFiles.map((f) => f.replaceAll('\\', '/').trim()).filter(Boolean);
  const install = files.some(
    (f) => f === 'bun.lock' || f === 'package.json' || f.endsWith('/package.json'),
  );
  const dbPush = files.some(
    (f) =>
      f.startsWith('packages/server/src/db/migrations/') ||
      f.startsWith('packages/server/src/db/tables/') ||
      /^packages\/server\/src\/db\/[^/]*-?schema\.ts$/.test(f),
  );
  const devRestart = files.some(
    (f) => f === 'rsbuild.config.ts' || f === 'tsconfig.json' || f.startsWith('rsbuild.'),
  );
  const apiRestart =
    install ||
    dbPush ||
    files.some(
      (f) =>
        f.startsWith('packages/server/src/') ||
        f.startsWith('.dev/scripts/db') ||
        f === '.env.example' ||
        f === 'drizzle.config.ts',
    );
  return {
    clientOnly: !apiRestart && !devRestart,
    apiRestart,
    dbPush,
    install,
    devRestart,
  };
}

if (import.meta.main) {
  const files = process.argv.slice(2);
  const input = files.length ? files : (await new Response(Bun.stdin.stream()).text()).split('\n');
  console.log(JSON.stringify(classifyUpdate(input)));
}
