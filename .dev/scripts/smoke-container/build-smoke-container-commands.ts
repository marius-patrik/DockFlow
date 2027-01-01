export interface SmokeContainerOptions {
  image: string;
  databaseUrl: string;
  authSecret: string;
}

/** Docker commands that build the app image and run the smoke suite
 * inside it (PLAN row 44). Postgres stays a CI service on the host;
 * the container reaches it through host-gateway, so DATABASE_URL is
 * passed in already rewritten by the caller. The in-container runner
 * derives its list from the smoke registry shipped in the image
 * (.dev/scripts/smoke-registry.ts, smoke lane) — the same derived
 * list verify runs on the host, restated nowhere. */
export function buildSmokeContainerCommands(options: SmokeContainerOptions): string[][] {
  return [
    // buildx + GHA layer cache: apt/toolchain/install layers keyed
    // by Dockerfile+manifests; source-only changes reuse them
    // (smoke-container median 4.7m, slowest job, 2026-12-31).
    // Cache never skips the smoke run below.
    [
      'docker',
      'buildx',
      'build',
      '--load',
      '--cache-from',
      'type=gha,scope=dockflow-smoke',
      '--cache-to',
      'type=gha,scope=dockflow-smoke,mode=max',
      '--tag',
      options.image,
      '.',
    ],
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
        "import { spawnSync } from 'node:child_process';",
        "import { smokesInLane } from './.dev/scripts/smoke-registry.ts';",
        "const smokes = smokesInLane('smoke');",
        // Fail closed: an empty lane (renamed dir, bad image) is a
        // broken suite, never a green 0/0 run.
        'if (smokes.length === 0) { console.error("no smoke tests found in container"); process.exit(1); }',
        'let failed = 0;',
        'for (const smoke of smokes) {',
        '  console.log(`smoke: ${smoke.path}`);',
        "  const run = spawnSync('bun', ['run', smoke.path], { stdio: 'inherit', timeout: smoke.timeoutMs });",
        '  if (run.status !== 0) failed += 1;',
        '}',
        'console.log(`${smokes.length - failed}/${smokes.length} smokes passed in container`);',
        'process.exit(failed === 0 ? 0 : 1);',
      ].join('\n'),
    ],
  ];
}
