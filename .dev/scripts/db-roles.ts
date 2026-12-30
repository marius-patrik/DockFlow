/**
 * `bun run db:roles` — host provisioning for the app non-owner RLS
 * enforcement switch (database.md §5/§15, .dev/ops/README.md).
 *
 *   bun run db:roles -- --check
 *   bun run db:roles -- --apply --write-env
 *   bun run db:roles -- --rollback --write-env
 *
 * `--check` connects as DATABASE_URL and reports whether workspace RLS
 * is provably enforced or the exact blockers (exit 1 when bypassable).
 * `--apply` connects as ADMIN_DATABASE_URL ?? MIGRATION_DATABASE_URL ??
 * DATABASE_URL (a superuser, or a CREATEROLE admin on a deployment
 * whose roles already carry the right BYPASSRLS attributes), creates/
 * refreshes the migrator/app/panel roles with LOGIN + passwords,
 * transfers table/sequence/function ownership to the migrator, grants
 * the app role DML only, FORCEs workspace RLS, verifies as the app
 * role (cross-tenant probe in a rolled-back transaction), and only
 * then rewrites .env (DATABASE_URL=app, MIGRATION_DATABASE_URL=
 * migrator, DATABASE_RLS_ENFORCEMENT=enforce; original backed up to
 * .env.pre-rls.bak). Passwords are generated unless
 * DATABASE_APP_PASSWORD/DATABASE_MIGRATOR_PASSWORD are set in the
 * shell; they are never printed. Generated passwords require
 * --write-env so they cannot be lost. `--rollback` restores the
 * pre-switch DATABASE_URL from the backup and sets enforcement=warn
 * (the previous role keeps a DML grant from --apply for exactly this).
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export interface DbRolesArgs {
  mode: 'check' | 'apply' | 'rollback';
  writeEnv: boolean;
  envFile: string;
}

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

/**
 * Set KEY=value lines in env-file text, preserving everything else.
 * Duplicate KEY lines collapse to the first position: a stale second
 * DATABASE_URL/DATABASE_RLS_ENFORCEMENT line must not override the
 * enforcement flip depending on the loader's duplicate handling.
 */
export function updateEnvText(text: string, updates: Record<string, string>): string {
  let out = text;
  for (const [key, value] of Object.entries(updates)) {
    if (!/^[A-Z_][A-Z0-9_]*$/.test(key)) throw new Error(`invalid env key: ${key}`);
    if (/[\r\n]/.test(value)) throw new Error(`env value for ${key} must be a single line`);
    const line = `${key}=${/[\s#"]/.test(value) ? JSON.stringify(value) : value}`;
    let replaced = false;
    const lines = out.split('\n').filter((existing) => {
      if (!existing.startsWith(`${key}=`)) return true;
      if (replaced) return false;
      replaced = true;
      return true;
    });
    out = replaced
      ? lines.map((existing) => (existing.startsWith(`${key}=`) ? line : existing)).join('\n')
      : `${out.replace(/\n?$/, '\n')}${line}\n`;
  }
  return out;
}

/**
 * Read one KEY=value from env-file text (quotes stripped), or null.
 * The last occurrence wins, matching env loaders, so rollback reads
 * the DATABASE_URL that was actually in effect from a backup that
 * carries duplicate lines.
 */
export function readEnvValue(text: string, key: string): string | null {
  const matches = [...text.matchAll(new RegExp(`^${key}=(.*)$`, 'gm'))];
  const match = matches[matches.length - 1];
  if (!match) return null;
  const raw = (match[1] ?? '').trim();
  if (raw.startsWith('"') && raw.endsWith('"')) {
    try {
      return JSON.parse(raw) as string;
    } catch {
      return raw.slice(1, -1);
    }
  }
  return raw || null;
}

/** Admin URL with user/password swapped for a provisioned role. */
export function buildRoleUrl(adminUrl: string, user: string, password: string): string {
  const url = new URL(adminUrl);
  url.username = encodeURIComponent(user);
  url.password = encodeURIComponent(password);
  return url.toString();
}

/** URL with the password masked, safe to print. */
export function redactUrl(raw: string): string {
  try {
    const url = new URL(raw);
    if (url.password) url.password = '***';
    return url.toString();
  } catch {
    return '(unparseable url)';
  }
}

function loadEnvFile(envFile: string): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = {};
  if (existsSync(envFile)) {
    const text = readFileSync(envFile, 'utf8');
    for (const match of text.matchAll(/^([A-Z_][A-Z0-9_]*)=(.*)$/gm)) {
      env[match[1] as string] = readEnvValue(text, match[1] as string) ?? undefined;
    }
  }
  return { ...env, ...process.env };
}

async function check(env: Record<string, string | undefined>): Promise<number> {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) {
    console.error('db:roles --check: DATABASE_URL is not set');
    return 2;
  }
  const { Pool } = await import('pg');
  const { collectRlsEnforcementFacts } = await import(
    '../../packages/server/src/database/collect-rls-enforcement-facts'
  );
  const { classifyRlsEnforcement } = await import(
    '../../packages/server/src/database/classify-rls-enforcement'
  );
  const { resolveRlsEnforcement } = await import(
    '../../packages/server/src/database/resolve-rls-enforcement'
  );
  const { sideDatabaseUrlBlockers } = await import(
    '../../packages/server/src/database/side-database-url-blockers'
  );
  const pool = new Pool({ connectionString: databaseUrl });
  try {
    const facts = await collectRlsEnforcementFacts(pool, env);
    const result = classifyRlsEnforcement(facts, resolveRlsEnforcement(env));
    console.log(
      `db:roles check: mode=${result.mode} enforced=${result.enforced} ` +
        `app=${facts.current.name} migrator=${facts.migrator.name} panel=${facts.panel.name} ` +
        `owned=${facts.ownedTables}/${facts.totalTables}`,
    );
    for (const detail of result.details) console.log(`  blocker: ${detail}`);
    // The startup gate proves the primary pool only; a direct/replica
    // side connection as migrator/panel bypasses it (ops README).
    const sideBlockers = sideDatabaseUrlBlockers(env, {
      migrator: facts.migrator.name,
      panel: facts.panel.name,
    });
    for (const detail of sideBlockers) console.log(`  blocker: ${detail}`);
    if (!result.enforced) {
      console.log(
        '  provision: bun run db:roles -- --apply --write-env (host action, .dev/ops/README.md § RLS enforcement)',
      );
    }
    return result.enforced && sideBlockers.length === 0 ? 0 : 1;
  } finally {
    await pool.end();
  }
}

async function apply(args: DbRolesArgs, env: Record<string, string | undefined>): Promise<number> {
  const adminUrl =
    env.ADMIN_DATABASE_URL?.trim() || env.MIGRATION_DATABASE_URL?.trim() || env.DATABASE_URL;
  if (!adminUrl) {
    console.error(
      'db:roles --apply: set ADMIN_DATABASE_URL (or MIGRATION_DATABASE_URL/DATABASE_URL)',
    );
    return 2;
  }
  const generatedApp = !env.DATABASE_APP_PASSWORD;
  const generatedMigrator = !env.DATABASE_MIGRATOR_PASSWORD;
  if ((generatedApp || generatedMigrator) && !args.writeEnv) {
    console.error(
      'db:roles --apply: generated role passwords require --write-env so they are stored, never printed; ' +
        'or set DATABASE_APP_PASSWORD and DATABASE_MIGRATOR_PASSWORD in the shell',
    );
    return 2;
  }
  const appPassword = env.DATABASE_APP_PASSWORD ?? randomBytes(32).toString('base64url');
  const migratorPassword = env.DATABASE_MIGRATOR_PASSWORD ?? randomBytes(32).toString('base64url');

  const { Pool } = await import('pg');
  const { configuredRoleNames } = await import(
    '../../packages/server/src/database/configured-role-names'
  );
  const { rlsEnforcementSql } = await import('../../packages/server/src/db/rls-enforcement-sql');
  const { collectRlsEnforcementFacts } = await import(
    '../../packages/server/src/database/collect-rls-enforcement-facts'
  );
  const { classifyRlsEnforcement } = await import(
    '../../packages/server/src/database/classify-rls-enforcement'
  );
  const names = configuredRoleNames(env);
  if (names.app === names.migrator || names.app === names.panel || names.migrator === names.panel) {
    console.error('db:roles --apply: migrator/app/panel role names must be distinct');
    return 2;
  }
  // Preflight before any database change: flipping the primary pool
  // while a direct/replica side URL still connects as the migrator
  // or panel role would leave workspace RLS bypassable.
  const { sideDatabaseUrlBlockers } = await import(
    '../../packages/server/src/database/side-database-url-blockers'
  );
  const sideBlockers = sideDatabaseUrlBlockers(env, names);
  if (sideBlockers.length > 0) {
    for (const detail of sideBlockers) console.error(`db:roles --apply: ${detail}`);
    return 2;
  }

  const admin = new Pool({ connectionString: adminUrl });
  const client = await admin.connect();
  let previousUser = '';
  try {
    const me = await client.query<{
      current_user: string;
      rolsuper: boolean;
      rolcreaterole: boolean;
    }>(`select current_user, rolsuper, rolcreaterole from pg_roles where rolname = current_user`);
    previousUser = me.rows[0]?.current_user ?? '';
    if (!me.rows[0]?.rolsuper && !me.rows[0]?.rolcreaterole) {
      console.error(
        `db:roles --apply: ${previousUser} is neither superuser nor CREATEROLE; ` +
          'role creation needs a host/database admin action (set ADMIN_DATABASE_URL to an admin connection)',
      );
      return 2;
    }
    const owners = await client.query<{ owner: string }>(
      `select distinct pg_get_userbyid(relowner) as owner from pg_class
        where relnamespace in (select oid from pg_namespace where nspname in ('app','auth','system','public'))
          and relkind in ('r', 'p', 'S', 'v', 'm', 'f')`,
    );
    const foreignOwners = owners.rows.map((r) => r.owner).filter((o) => o !== names.migrator);
    if (!me.rows[0]?.rolsuper && foreignOwners.some((o) => o !== previousUser)) {
      console.error(
        `db:roles --apply: tables are owned by ${foreignOwners.join(', ')} and ${previousUser} ` +
          'is not superuser; ownership transfer needs a host/database admin action',
      );
      return 2;
    }

    await client.query('begin');
    await client.query(`set local lock_timeout = '5s'`);
    await client.query(
      rlsEnforcementSql(names, Number.parseInt(env.DATABASE_SLOW_QUERY_LOG_MS ?? '', 10)),
    );
    for (const [role, password] of [
      [names.migrator, migratorPassword],
      [names.app, appPassword],
    ] as const) {
      const { rows } = await client.query<{ stmt: string }>(
        `select format('alter role %I login password %L', $1::text, $2::text) as stmt`,
        [role, password],
      );
      await client.query(rows[0]?.stmt ?? '');
    }
    await client.query(`alter role "${names.panel}" nologin`);
    // Ownership to the migrator: tables/sequences/views in app/auth/system,
    // functions in public + dockflow_private, the private schema.
    await client.query(
      `do $$
       declare r record;
       begin
         for r in
           select n.nspname as schemaname, c.relname, c.relkind from pg_class c
            join pg_namespace n on n.oid = c.relnamespace
            where n.nspname in ('app', 'auth', 'system', 'public')
              and c.relkind in ('r', 'p', 'S', 'v', 'm', 'f')
              and pg_get_userbyid(c.relowner) <> '${names.migrator}'
         loop
           execute format('alter %s %I.%I owner to "${names.migrator}"',
             case r.relkind when 'S' then 'sequence' when 'v' then 'view'
                            when 'm' then 'materialized view' when 'f' then 'foreign table'
                            else 'table' end,
             r.schemaname, r.relname);
         end loop;
         for r in
           select n.nspname, p.proname,
                  pg_get_function_identity_arguments(p.oid) as args, p.prokind
             from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname in ('app', 'auth', 'system', 'public', 'dockflow_private')
              and pg_get_userbyid(p.proowner) <> '${names.migrator}'
         loop
           execute format('alter %s %I.%I(%s) owner to "${names.migrator}"',
             case r.prokind when 'p' then 'procedure' when 'a' then 'aggregate'
                            else 'function' end,
             r.nspname, r.proname, r.args);
         end loop;
         if exists (select from pg_namespace where nspname = 'dockflow_private') then
           execute 'alter schema dockflow_private owner to "${names.migrator}"';
         end if;
       end $$`,
    );
    // Rollback path: the previous connection role keeps DML so
    // --rollback (DATABASE_URL back, enforcement=warn) still serves.
    if (![names.app, names.migrator, names.panel].includes(previousUser)) {
      await client.query(
        `grant select, insert, update, delete on all tables in schema app, auth, system to "${previousUser}"`,
      );
      await client.query(
        `grant usage, select, update on all sequences in schema app, auth, system to "${previousUser}"`,
      );
    }
    // Second pass now that the helper is migrator-owned: FORCE RLS,
    // default privileges for migrator-created objects, panel grants.
    await client.query(
      rlsEnforcementSql(names, Number.parseInt(env.DATABASE_SLOW_QUERY_LOG_MS ?? '', 10)),
    );
    await client.query('commit');
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    console.error(
      `db:roles --apply failed, nothing committed: ${error instanceof Error ? error.message : String(error)}`,
    );
    return 1;
  } finally {
    client.release();
    await admin.end();
  }

  const appUrl = buildRoleUrl(adminUrl, names.app, appPassword);
  const migratorUrl = buildRoleUrl(adminUrl, names.migrator, migratorPassword);

  // Verify as the app role before touching .env.
  const appPool = new Pool({ connectionString: appUrl });
  try {
    const facts = await collectRlsEnforcementFacts(appPool, env);
    const result = classifyRlsEnforcement(facts, 'enforce');
    if (!result.enforced) {
      console.error(
        'db:roles --apply: roles provisioned but enforcement still blocked; .env unchanged:',
      );
      for (const detail of result.details) console.error(`  blocker: ${detail}`);
      return 1;
    }
    const probe = await appPool.connect();
    try {
      await probe.query('begin');
      const suffix = randomUUID().slice(0, 8);
      const userA = `rls-probe-a-${suffix}`;
      const userB = `rls-probe-b-${suffix}`;
      await probe.query(
        `insert into "user" (id, name, email, email_verified, created_at, updated_at)
         values ($1, 'RLS probe A', $2, true, now(), now()),
                ($3, 'RLS probe B', $4, true, now(), now())`,
        [userA, `${userA}@test.invalid`, userB, `${userB}@test.invalid`],
      );
      await probe.query(`select set_config('app.user_id', $1, true)`, [userA]);
      const ws = await probe.query<{ id: string }>(
        `insert into workspaces (id, owner_id, name, slug) values ($1, $2, 'probe', $3) returning id`,
        [randomUUID(), userA, `probe-${suffix}`],
      );
      await probe.query(`select set_config('app.user_id', $1, true)`, [userB]);
      const cross = await probe.query('select id from workspaces where id = $1', [ws.rows[0]?.id]);
      if (cross.rowCount !== 0) {
        console.error(
          'db:roles --apply: cross-tenant probe leaked a workspace row; .env unchanged',
        );
        return 1;
      }
      await probe.query('savepoint panel_probe');
      try {
        await probe.query(`set local role "${names.panel}"`);
        await probe.query('select id from "user" limit 1');
        console.error(
          'db:roles --apply: panel role could read internal table "user"; .env unchanged',
        );
        return 1;
      } catch {
        await probe.query('rollback to savepoint panel_probe');
      }
      await probe.query('rollback');
    } finally {
      probe.release();
    }
  } finally {
    await appPool.end();
  }

  if (args.writeEnv) {
    const envPath = path.resolve(args.envFile);
    const original = existsSync(envPath) ? readFileSync(envPath, 'utf8') : '';
    // Keep the first pre-switch backup: re-applying must not replace
    // the rollback target with the already-enforced env.
    if (original && !existsSync(`${envPath}.pre-rls.bak`)) {
      writeFileSync(`${envPath}.pre-rls.bak`, original, { mode: 0o600 });
      chmodSync(`${envPath}.pre-rls.bak`, 0o600);
    }
    writeFileSync(
      envPath,
      updateEnvText(original, {
        DATABASE_URL: appUrl,
        MIGRATION_DATABASE_URL: migratorUrl,
        DATABASE_RLS_ENFORCEMENT: 'enforce',
        DATABASE_MIGRATOR_ROLE: names.migrator,
        DATABASE_APP_ROLE: names.app,
        DATABASE_PANEL_ROLE: names.panel,
      }),
      { mode: 0o600 },
    );
    chmodSync(envPath, 0o600);
    console.log(
      `db:roles apply: enforced. ${args.envFile} updated (DATABASE_URL=${redactUrl(appUrl)}, ` +
        `MIGRATION_DATABASE_URL=${redactUrl(migratorUrl)}, DATABASE_RLS_ENFORCEMENT=enforce); ` +
        `backup at ${args.envFile}.pre-rls.bak. Restart the API to pick it up.`,
    );
  } else {
    console.log(
      `db:roles apply: enforced as ${names.app}. Set DATABASE_URL to the app-role URL ` +
        `(${redactUrl(appUrl)} with the supplied password), MIGRATION_DATABASE_URL to the ` +
        `migrator URL (${redactUrl(migratorUrl)}), DATABASE_RLS_ENFORCEMENT=enforce, then restart.`,
    );
  }
  return 0;
}

function rollback(args: DbRolesArgs): number {
  if (!args.writeEnv) {
    console.error('db:roles --rollback needs --write-env');
    return 2;
  }
  const envPath = path.resolve(args.envFile);
  const backupPath = `${envPath}.pre-rls.bak`;
  if (!existsSync(backupPath) || !existsSync(envPath)) {
    console.error(`db:roles --rollback: no backup at ${backupPath}; restore DATABASE_URL manually`);
    return 2;
  }
  const previousUrl = readEnvValue(readFileSync(backupPath, 'utf8'), 'DATABASE_URL');
  if (!previousUrl) {
    console.error('db:roles --rollback: backup has no DATABASE_URL');
    return 2;
  }
  writeFileSync(
    envPath,
    updateEnvText(readFileSync(envPath, 'utf8'), {
      DATABASE_URL: previousUrl,
      DATABASE_RLS_ENFORCEMENT: 'warn',
    }),
    { mode: 0o600 },
  );
  chmodSync(envPath, 0o600);
  console.log(
    `db:roles rollback: DATABASE_URL restored to ${redactUrl(previousUrl)}, ` +
      'DATABASE_RLS_ENFORCEMENT=warn. Restart the API. Roles/grants stay (idempotent to re-apply).',
  );
  return 0;
}

if (import.meta.main) {
  const args = parseDbRolesArgs(process.argv.slice(2));
  const env = loadEnvFile(args.envFile);
  process.exit(
    args.mode === 'check'
      ? await check(env)
      : args.mode === 'apply'
        ? await apply(args, env)
        : rollback(args),
  );
}
