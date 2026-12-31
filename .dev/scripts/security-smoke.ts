// biome-ignore-all lint/style/useNamingConvention: env var names are the fixture
/**
 * Security regression checks for the 2026-12-27 audit + code-review
 * findings: symlink .env bypass, app-internal directories (data/ incl.
 * GitHub tokens, .git/, .postgres-data/), git diff env leak, PTY env
 * allowlist, PDF/browser SSRF guard (incl. redirect hops),
 * internal-table hiding, read-only SQL multi-statement bypass
 * (Postgres/MySQL/SQLite) and the restricted panel role.
 * Run: bun run .dev/scripts/security-smoke.ts
 */
import { mkdir, rm, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { assertUpstreamUrlAllowed } from '../../packages/server/src/assert-upstream-url-allowed';
import { assertWorkspacePathAllowed } from '../../packages/server/src/assert-workspace-path-allowed';
import { INTERNAL_TABLES, isInternalTable } from '../../packages/server/src/database';
import { createDriver } from '../../packages/server/src/db-drivers';
import { filterEnvFileDiffSections } from '../../packages/server/src/git';
import { isEnvFile } from '../../packages/server/src/is-env-file';
import { isInternalWorkspacePath } from '../../packages/server/src/is-internal-workspace-path';
import { fetchRemotePdf } from '../../packages/server/src/pdf';
import { resolveWorkspacePath } from '../../packages/server/src/resolve-workspace-path';
import { resolvesToForbiddenWorkspacePath } from '../../packages/server/src/resolves-to-forbidden-workspace-path';
import { countSqlStatements } from '../../packages/server/src/sql/count-sql-statements';
import { buildTerminalEnv } from '../../packages/server/src/terminal-env';

let failures = 0;
function check(name: string, condition: boolean, detail = '') {
  console.log(`${condition ? 'ok' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!condition) failures += 1;
}
async function rejects(name: string, run: () => Promise<unknown>) {
  try {
    await run();
    check(name, false, 'did not reject');
  } catch {
    check(name, true);
  }
}

// --- 1. Symlink .env bypass -------------------------------------------------
const scratch = path.join(process.cwd(), `.security-smoke-${process.pid}`);
await mkdir(scratch, { recursive: true });
try {
  await writeFile(path.join(scratch, '.env'), 'SECRET=1\n');
  await writeFile(path.join(scratch, '.env.example'), 'SECRET=\n');
  await writeFile(path.join(scratch, 'plain.txt'), 'hello\n');
  await symlink('.env', path.join(scratch, 'notes.txt'));
  await symlink('.env.example', path.join(scratch, 'example.txt'));
  const rel = (name: string) => path.relative(process.cwd(), path.join(scratch, name));

  check('isEnvFile .env', isEnvFile('.env'));
  check('isEnvFile nested .env.local', isEnvFile('a/.env.local'));
  check('isEnvFile allows .env.example', !isEnvFile('.env.example'));
  await rejects('requested .env refused', async () => resolveWorkspacePath(rel('.env')));
  await rejects('symlink notes.txt -> .env refused (resolved target)', () =>
    assertWorkspacePathAllowed(resolveWorkspacePath(rel('notes.txt')).abs),
  );
  await assertWorkspacePathAllowed(resolveWorkspacePath(rel('plain.txt')).abs);
  check('plain file allowed', true);
  await assertWorkspacePathAllowed(resolveWorkspacePath(rel('example.txt')).abs);
  check('symlink to .env.example allowed', true);
  await assertWorkspacePathAllowed(resolveWorkspacePath(rel('notes.txt')).abs, {
    allowFinalSymlink: true,
  });
  check('delete/rename of the link itself allowed', true);
  await rejects('write through symlinked dir to .env refused', async () => {
    await symlink('.', path.join(scratch, 'loop'));
    await assertWorkspacePathAllowed(path.join(scratch, 'loop', '.env'));
  });

  // App-internal directories: data/ (GitHub tokens), .git/, .postgres-data/.
  check('isInternalWorkspacePath data/gh', isInternalWorkspacePath('data/gh/u/hosts.yml'));
  check(
    'nested packages/client/src/data is not internal',
    !isInternalWorkspacePath('packages/client/src/data/fixtures.json'),
  );
  await rejects('requested data/gh hosts.yml refused', async () =>
    resolveWorkspacePath('data/gh/some-user/hosts.yml'),
  );
  await rejects('requested data/ refused', async () => resolveWorkspacePath('data'));
  await rejects('requested .git/config refused', async () => resolveWorkspacePath('.git/config'));
  await rejects('requested .postgres-data refused', async () =>
    resolveWorkspacePath('.postgres-data/PG_VERSION'),
  );
  check(
    'nested data folder resolves fine',
    resolveWorkspacePath('packages/client/src/data/fixtures.json').rel ===
      'packages/client/src/data/fixtures.json',
  );
  await symlink(path.join(process.cwd(), 'data'), path.join(scratch, 'data-link'));
  await rejects('symlink into data/ refused (resolved target)', () =>
    assertWorkspacePathAllowed(resolveWorkspacePath(rel('data-link/gh')).abs),
  );
  await symlink(path.join(process.cwd(), '.git'), path.join(scratch, 'git-link'));
  await rejects('symlink into .git/ refused (resolved target)', () =>
    assertWorkspacePathAllowed(resolveWorkspacePath(rel('git-link/config')).abs),
  );
  await assertWorkspacePathAllowed(resolveWorkspacePath(rel('data-link')).abs, {
    allowFinalSymlink: true,
  });
  check('delete/rename of a link into data/ itself allowed', true);

  // Dangling links into absent targets (the app container image
  // excludes .git/): the lexical target is refused exactly like a
  // live one, for .git/ and for .env alike.
  const absentRoot = path.join(scratch, 'absent-root');
  await mkdir(absentRoot, { recursive: true });
  await symlink(path.join(absentRoot, '.git'), path.join(absentRoot, 'git-link'));
  await rejects('dangling symlink into absent .git/ refused (lexical target)', () =>
    assertWorkspacePathAllowed(path.join(absentRoot, 'git-link', 'config'), {
      root: absentRoot,
    }),
  );
  check(
    'dangling symlink into absent .git/ hidden in listings',
    await resolvesToForbiddenWorkspacePath(path.join(absentRoot, 'git-link'), absentRoot),
  );
  await symlink('.env', path.join(absentRoot, 'notes.txt'));
  await rejects('dangling symlink to absent .env refused (lexical target)', () =>
    assertWorkspacePathAllowed(path.join(absentRoot, 'notes.txt'), { root: absentRoot }),
  );
  await symlink('missing.txt', path.join(absentRoot, 'broken.txt'));
  await assertWorkspacePathAllowed(path.join(absentRoot, 'broken.txt'), { root: absentRoot });
  check('dangling symlink to ordinary absent file allowed', true);
} finally {
  await rm(scratch, { recursive: true, force: true });
}

// --- 2. git diff env filtering ----------------------------------------------
const diff = [
  'diff --git a/.env b/.env',
  '--- a/.env',
  '+++ b/.env',
  '@@ -1 +1 @@',
  '-SECRET=old',
  '+SECRET=new',
  'diff --git a/packages/client/src/app.ts b/packages/client/src/app.ts',
  '--- a/packages/client/src/app.ts',
  '+++ b/packages/client/src/app.ts',
  '@@ -1 +1 @@',
  '-a',
  '+b',
  'diff --git a/data/gh/u/hosts.yml b/data/gh/u/hosts.yml',
  '--- a/data/gh/u/hosts.yml',
  '+++ b/data/gh/u/hosts.yml',
  '@@ -1 +1 @@',
  '-oauth_token: old',
  '+oauth_token: new',
  'diff --git a/.env.example b/.env.example',
  '--- a/.env.example',
  '+++ b/.env.example',
  '@@ -1 +1 @@',
  '-X=',
  '+Y=',
  '',
].join('\n');
const filtered = filterEnvFileDiffSections(diff);
check('git diff drops .env section', !filtered.includes('SECRET=new'));
check('git diff drops data/ section', !filtered.includes('oauth_token'));
check('git diff keeps normal section', filtered.includes('packages/client/src/app.ts'));
check('git diff keeps .env.example section', filtered.includes('.env.example'));

// --- 3. PTY env allowlist ----------------------------------------------------
const env = buildTerminalEnv({
  PATH: '/usr/bin',
  HOME: '/home/test',
  BETTER_AUTH_SECRET: 'nope',
  DATABASE_URL: 'postgres://nope',
  OPENAI_API_KEY: 'nope',
  LC_ALL: 'en_US.UTF-8',
  HTTPS_PROXY: 'http://proxy:3128',
});
check(
  'terminal env keeps PATH/HOME/LC_*/proxy',
  env.PATH === '/usr/bin' && env.LC_ALL !== undefined,
);
check(
  'terminal env drops secrets',
  !('BETTER_AUTH_SECRET' in env) && !('DATABASE_URL' in env) && !('OPENAI_API_KEY' in env),
);
check('terminal env sets TERM', env.TERM === 'xterm-256color');

// --- 4/5. SSRF guard ----------------------------------------------------------
const blockedByDefault = [
  'http://127.0.0.1:3001/',
  'http://[::1]/',
  'http://[::ffff:127.0.0.1]/',
  'http://[fe80::1]/',
  'http://[fd00::1]/',
  'http://169.254.169.254/latest/meta-data/',
  'http://metadata.google.internal/',
  'http://localhost:5173/',
  'http://192.168.1.1/',
  'http://10.0.0.5/',
  'http://100.64.0.1/',
  'file:///etc/passwd',
];
for (const raw of blockedByDefault) {
  await rejects(`SSRF blocked by default: ${raw}`, () => assertUpstreamUrlAllowed(new URL(raw)));
}
await assertUpstreamUrlAllowed(new URL('http://8.8.8.8/'));
check('public IP allowed', true);
await assertUpstreamUrlAllowed(new URL('http://192.168.1.1/'), { allowPrivateNetwork: true });
check('LAN allowed with allowPrivateNetwork (PDF proxy)', true);
await rejects('loopback still blocked with allowPrivateNetwork', () =>
  assertUpstreamUrlAllowed(new URL('http://127.0.0.1/'), { allowPrivateNetwork: true }),
);
await rejects('metadata still blocked with allowPrivateNetwork+loopback', () =>
  assertUpstreamUrlAllowed(new URL('http://169.254.169.254/'), {
    allowPrivateNetwork: true,
    allowLoopback: true,
  }),
);
await assertUpstreamUrlAllowed(new URL('http://127.0.0.1:5173/'), {
  allowPrivateNetwork: true,
  allowLoopback: true,
});
check('loopback allowed only with explicit allowLoopback (browser opt-in)', true);

// PDF proxy: redirect hop to metadata is re-validated and blocked.
const realFetch = globalThis.fetch;
let fetchCalls = 0;
globalThis.fetch = (async () => {
  fetchCalls += 1;
  return new Response(null, {
    status: 302,
    headers: { location: 'http://169.254.169.254/latest/meta-data/' },
  });
}) as unknown as typeof fetch;
try {
  await rejects('PDF proxy blocks redirect to metadata', () =>
    fetchRemotePdf('http://8.8.8.8/doc.pdf'),
  );
  check('PDF proxy never fetched the metadata hop', fetchCalls === 1, `${fetchCalls} calls`);
  await rejects('PDF proxy blocks loopback directly', () =>
    fetchRemotePdf('http://127.0.0.1:3001/doc.pdf'),
  );
  await rejects('PDF proxy blocks embedded credentials', () =>
    fetchRemotePdf('http://user:pass@8.8.8.8/doc.pdf'),
  );
} finally {
  globalThis.fetch = realFetch;
}

// --- 6. Internal tables -------------------------------------------------------
for (const table of [
  'user',
  'session',
  'account',
  'verification',
  'keychain_vaults',
  'keychain_items',
  'db_connections',
]) {
  check(`internal table hidden: ${table}`, isInternalTable(table));
}
check('user table not internal', !isInternalTable('my_notes'));

// --- 7. Read-only SQL: statement counting -------------------------------------
check('count: single select', countSqlStatements('select 1') === 1);
check('count: trailing semicolon', countSqlStatements('select 1;') === 1);
check('count: commit; delete is two', countSqlStatements('commit; delete from t') === 2);
check('count: semicolon in string', countSqlStatements("select ';'; select 2") === 2);
check('count: semicolon in quoted ident', countSqlStatements('select "a;b" from t') === 1);
check('count: semicolon in comment', countSqlStatements('select 1 -- ; delete\n') === 1);
check('count: dollar-quoted body', countSqlStatements('do $$ begin delete from t; end $$') === 1);
check('count: empty', countSqlStatements('  -- nothing\n') === 0);

// --- 8. Read-only SQL: SQLite driver -------------------------------------------
const sqliteFile = `security-smoke-${process.pid}.db`;
const sqlite = createDriver({ engine: 'sqlite', filePath: sqliteFile });
try {
  await sqlite.query('create table probe (id integer primary key, note text)', false);
  await sqlite.query("insert into probe (note) values ('hello')", false);
  const read = await sqlite.query('select note from probe', true);
  check('sqlite read-only select works', read.rows[0]?.note === 'hello');
  await rejects('sqlite read-only delete refused by engine', () =>
    sqlite.query('delete from probe', true),
  );
  await rejects('sqlite read-only multi-statement refused', () =>
    sqlite.query('pragma query_only = off; delete from probe', true),
  );
  await rejects('sqlite write multi-statement refused (not silently truncated)', () =>
    sqlite.query('delete from probe; select 1', false),
  );
  await rejects('sqlite ATTACH refused', () => sqlite.query("attach 'other.db' as other", true));
  const after = await sqlite.query('select count(*) as n from probe', true);
  check('sqlite probe row survived read-only attempts', after.rows[0]?.n === 1);
} finally {
  await sqlite.close().catch(() => undefined);
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    await rm(path.join(process.cwd(), 'data', `${sqliteFile}${suffix}`), { force: true });
  }
}

// --- 9. Read-only SQL: MySQL multi-statement guard (no server needed) ----------
const mysql = createDriver({
  engine: 'mysql',
  host: '127.0.0.1',
  port: 1,
  database: 'nope',
  username: 'nope',
  password: 'nope',
});
try {
  await mysql.query('commit; delete from t', true);
  check('mysql read-only multi-statement refused before connecting', false, 'did not reject');
} catch (error) {
  check(
    'mysql read-only multi-statement refused before connecting',
    error instanceof Error && error.message.includes('single SQL statement'),
    error instanceof Error ? error.message : String(error),
  );
}
await mysql.close().catch(() => undefined);

// --- 10. Read-only SQL + restricted role: Postgres (skipped when unreachable) --
const pg = createDriver({
  engine: 'postgres',
  host: '127.0.0.1',
  port: 5432,
  database: 'dockflow',
  username: 'dockflow',
  password: 'dockflow',
});
const pgReachable = await pg
  .test()
  .then(() => true)
  .catch(() => false);
if (!pgReachable) {
  console.log('skip  postgres checks (built-in database unreachable)');
} else {
  const probe = `security_smoke_probe_${process.pid}`;
  const restricted = { hideInternalTables: INTERNAL_TABLES };
  try {
    await pg.query(`create table ${probe} (id integer primary key, note text)`, false, restricted);
    await pg.query(`insert into ${probe} (id, note) values (1, 'hello')`, false, restricted);
    const read = await pg.query(`select note from ${probe}`, true, restricted);
    check('pg restricted read of user table works', read.rows[0]?.note === 'hello');
    await rejects('pg read-only multi-statement refused by engine', () =>
      pg.query(`commit; delete from ${probe}`, true, restricted),
    );
    await rejects('pg read-only delete refused by engine', () =>
      pg.query(`delete from ${probe}`, true, restricted),
    );
    await rejects('pg restricted role cannot read internal table', () =>
      pg.query('select count(*) from "user"', true, restricted),
    );
    await rejects('pg restricted write cannot touch internal table', () =>
      pg.query('delete from "user"', false, restricted),
    );
    await rejects('pg restricted role cannot COPY to program', () =>
      pg.query("copy (select 1) to program 'cat > /tmp/dockflow-smoke-copy'", true, restricted),
    );
    await rejects('pg restricted role cannot read server files', () =>
      pg.query("select pg_read_file('/etc/hostname')", true, restricted),
    );
    const after = await pg.query(`select count(*)::int as n from ${probe}`, true, restricted);
    check('pg probe row survived read-only attempts', after.rows[0]?.n === 1);
  } finally {
    await pg.query(`drop table if exists ${probe}`, false, restricted).catch(() => undefined);
  }
}
await pg.close().catch(() => undefined);

console.log(failures === 0 ? '\nAll security smoke checks passed' : `\n${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
