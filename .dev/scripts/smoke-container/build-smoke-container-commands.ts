export interface SmokeContainerOptions {
  image: string;
  databaseUrl: string;
  authSecret: string;
}

/** Docker commands that build the app image and run the smoke suite
 * inside it (PLAN row 44). Postgres stays a CI service on the host;
 * the container reaches it through host-gateway, so DATABASE_URL is
 * passed in already rewritten by the caller. The in-container command
 * mirrors verify's build shard smoke glob, minus client-smoke (that
 * one drives a real browser and stays in the headless shard). */
export function buildSmokeContainerCommands(options: SmokeContainerOptions): string[][] {
  return [
    ['docker', 'build', '--tag', options.image, '.'],
    [
      'docker',
      'run',
      '--rm',
      '--add-host',
      'host.docker.internal:host-gateway',
      '--env',
      `DATABASE_URL=${options.databaseUrl}`,
      '--env',
      `BETTER_AUTH_SECRET=${options.authSecret}`,
      options.image,
      'bun',
      '-e',
      [
        "import { globSync } from 'node:fs';",
        "import { spawnSync } from 'node:child_process';",
        "const smokes = globSync('.dev/scripts/*-smoke.ts')",
        "  .filter((s) => !s.endsWith('client-smoke.ts'))",
        '  .sort();',
        // Fail closed: an empty glob (renamed dir, bad image) is a
        // broken suite, never a green 0/0 run.
        'if (smokes.length === 0) { console.error("no smoke tests found in container"); process.exit(1); }',
        'let failed = 0;',
        'for (const smoke of smokes) {',
        '  console.log(`smoke: ${smoke}`);',
        "  const run = spawnSync('bun', ['run', smoke], { stdio: 'inherit', timeout: 300000 });",
        '  if (run.status !== 0) failed += 1;',
        '}',
        'console.log(`${smokes.length - failed}/${smokes.length} smokes passed in container`);',
        'process.exit(failed === 0 ? 0 : 1);',
      ].join('\n'),
    ],
  ];
}
