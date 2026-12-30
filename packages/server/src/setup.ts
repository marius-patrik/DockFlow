/**
 * Setup state (.agents/notes/requirements/setup-state.md): one query reporting every
 * first-run blocker with a one-click fix, so the empty workspace and
 * the setup-status shell element share a single source of truth.
 * Signed-out callers receive only the account item (slice 2B): gateway,
 * provider, backup and vault state stay behind sign-in. Checks degrade
 * to 'unknown' on error and never expose secret values.
 */
import { existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { githubConnections } from '@dockflow/client/db/github-auth-schema';
import { getDb } from '@dockflow/client/db/index';
import { keychainVaults } from '@dockflow/client/db/keychain-schema';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { eq } from 'drizzle-orm';
import { fetchGatewayModels } from './agent';
import { configuredProviders } from './auth';
import { publicProcedure, t } from './procedure';

export type SetupItemState = 'ok' | 'attention' | 'unknown';
export type SetupAction = { kind: 'sign-in' } | { kind: 'panel'; panel: string } | null;

export interface SetupItem {
  id: 'account' | 'github' | 'agent' | 'browser' | 'vault' | 'backup' | 'providers';
  label: string;
  state: SetupItemState;
  detail: string;
  action: SetupAction;
}

export interface SetupFacts {
  signedIn: boolean;
  githubConnected: boolean | null;
  gatewayUp: boolean;
  providerKeyPresent: boolean;
  browserAssetsPresent: boolean;
  vaultExists: boolean | null;
  lastBackupAt: string | null;
  providers: { github: boolean; google: boolean; apple: boolean };
}

function accountItem(signedIn: boolean): SetupItem {
  return {
    id: 'account',
    label: 'Account',
    state: signedIn ? 'ok' : 'attention',
    detail: signedIn
      ? 'Signed in; settings, layout and data sync to your account.'
      : 'Sign in so settings, layout and data persist per account.',
    action: signedIn ? null : { kind: 'sign-in' },
  };
}

function githubItem(facts: SetupFacts): SetupItem {
  const state: SetupItemState =
    !facts.signedIn || facts.githubConnected === null
      ? 'unknown'
      : facts.githubConnected
        ? 'ok'
        : 'attention';
  return {
    id: 'github',
    label: 'GitHub',
    state,
    detail: !facts.signedIn
      ? 'Connect after signing in (own OAuth app, device code, or personal access token).'
      : facts.githubConnected
        ? 'Connected.'
        : 'Connect GitHub to browse repos, issues and pull requests in-app.',
    action: facts.githubConnected ? null : { kind: 'panel', panel: 'github' },
  };
}

function agentItem(facts: SetupFacts): SetupItem {
  return {
    id: 'agent',
    label: 'Agent models',
    state: facts.gatewayUp && facts.providerKeyPresent ? 'ok' : 'attention',
    detail: !facts.gatewayUp
      ? 'LiteLLM gateway is unreachable; check the dockflow-litellm service.'
      : facts.providerKeyPresent
        ? 'Gateway reachable with a provider key configured.'
        : 'Add a provider key (OPENAI_API_KEY, ANTHROPIC_API_KEY, GEMINI_API_KEY or OPENROUTER_API_KEY) to .env, then restart the gateway.',
    action: { kind: 'panel', panel: 'agent' },
  };
}

function vaultItem(facts: SetupFacts): SetupItem {
  const state: SetupItemState =
    !facts.signedIn || facts.vaultExists === null
      ? 'unknown'
      : facts.vaultExists
        ? 'ok'
        : 'attention';
  return {
    id: 'vault',
    label: 'Keychain vault',
    state,
    detail: !facts.signedIn
      ? 'Create a vault after signing in.'
      : facts.vaultExists
        ? 'Vault exists; keep the recovery key somewhere safe.'
        : 'Create a vault for passwords, passkeys and one-time codes.',
    action: facts.vaultExists ? null : { kind: 'panel', panel: 'keychain' },
  };
}

/** Pure item builder (smoke-tested); the router only gathers facts. */
export function buildSetupItems(facts: SetupFacts): SetupItem[] {
  const items: SetupItem[] = [
    accountItem(facts.signedIn),
    githubItem(facts),
    agentItem(facts),
    {
      id: 'browser',
      label: 'Browser proxy',
      state: facts.browserAssetsPresent ? 'ok' : 'attention',
      detail: facts.browserAssetsPresent
        ? 'Scramjet service worker and inject script are in place.'
        : 'Scramjet assets are missing from packages/client/assets/scramjet/.',
      action: { kind: 'panel', panel: 'browser' },
    },
    vaultItem(facts),
    {
      id: 'backup',
      label: 'Backup',
      state: facts.lastBackupAt ? 'ok' : 'attention',
      detail: facts.lastBackupAt
        ? `Latest backup ${facts.lastBackupAt}.`
        : 'No backup found under data/backups/ yet.',
      action: null,
    },
    {
      id: 'providers',
      label: 'Social sign-in',
      state:
        facts.providers.google || facts.providers.apple || facts.providers.github
          ? 'ok'
          : 'attention',
      detail: [
        `GitHub ${facts.providers.github ? 'configured' : 'via device flow'}`,
        `Google ${facts.providers.google ? 'configured' : 'awaiting OAuth credentials'}`,
        `Apple ${facts.providers.apple ? 'configured' : 'needs a verified HTTPS domain'}`,
      ].join(' · '),
      action: null,
    },
  ];
  return items;
}

const PROVIDER_KEY_ENV = [
  'OPENAI_API_KEY',
  'ANTHROPIC_API_KEY',
  'GEMINI_API_KEY',
  'OPENROUTER_API_KEY',
  'OLLAMA_API_BASE',
];

async function gatherFacts(userId: string | null): Promise<SetupFacts> {
  const root = path.resolve(import.meta.dir, '../../..');
  let githubConnected: boolean | null = null;
  let vaultExists: boolean | null = null;
  const db = getDb();
  if (userId && db) {
    try {
      const [row] = await db
        .select({ userId: githubConnections.userId })
        .from(githubConnections)
        .where(eq(githubConnections.userId, userId))
        .limit(1);
      githubConnected = Boolean(row);
    } catch (error) {
      ignoreCaughtError(
        'gather facts in setup',
        error,
        'optional status query; the fallback reports unknown',
      );
      githubConnected = null;
    }
    try {
      const [row] = await db
        .select({ id: keychainVaults.id })
        .from(keychainVaults)
        .where(eq(keychainVaults.userId, userId))
        .limit(1);
      vaultExists = Boolean(row);
    } catch (error) {
      ignoreCaughtError(
        'gather facts in setup',
        error,
        'optional status query; the fallback reports unknown',
      );
      vaultExists = null;
    }
  }
  let lastBackupAt: string | null = null;
  try {
    const dir = path.join(root, 'data', 'backups');
    const newest = readdirSync(dir)
      .map((name) => statSync(path.join(dir, name)).mtimeMs)
      .sort((a, b) => b - a)[0];
    if (newest) lastBackupAt = new Date(newest).toISOString();
  } catch (error) {
    ignoreCaughtError(
      'gather facts in setup',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    lastBackupAt = null;
  }
  const gateway = await fetchGatewayModels(1500).catch(() => ({
    gateway: 'down' as const,
    models: [],
  }));
  return {
    signedIn: Boolean(userId),
    githubConnected,
    gatewayUp: gateway.gateway === 'up',
    providerKeyPresent: PROVIDER_KEY_ENV.some((name) => Boolean(process.env[name])),
    browserAssetsPresent:
      // Source checkout (client-package assets) or packaged install
      // (build copies them to dist/scramjet/, the served root).
      (existsSync(path.join(root, 'packages/client/assets/scramjet/sw.js')) &&
        existsSync(path.join(root, 'packages/client/assets/scramjet/inject.js'))) ||
      (existsSync(path.join(root, 'dist/scramjet/sw.js')) &&
        existsSync(path.join(root, 'dist/scramjet/inject.js'))),
    vaultExists,
    lastBackupAt,
    providers: configuredProviders,
  };
}

export const setupRouter = t.router({
  status: publicProcedure.query(async ({ ctx }) => {
    if (!ctx.session) {
      const items = [accountItem(false)];
      return { items, attention: 1 };
    }
    const items = buildSetupItems(await gatherFacts(ctx.session.user.id));
    return {
      items,
      attention: items.filter((item) => item.state === 'attention').length,
    };
  }),
});
