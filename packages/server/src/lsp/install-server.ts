import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { managedServerDir } from './managed-server-dir';
import type { LanguageServerDefinition } from './registry';
import { resolveServerCommand } from './resolve-server-command';

export interface InstallResult {
  serverId: string;
  installed: boolean;
  source: string | null;
  version: string | null;
  /** Present when Dockflow cannot install this server itself. */
  hint?: string;
}

const INSTALL_TIMEOUT_MS = 5 * 60 * 1000;

/**
 * Explicit managed install (.agents/requirements/lsp.md: no silent installs).
 * npm recipes install the exact pinned package into
 * data/language-servers/local/<serverId>/ with Bun (lockfile records
 * integrity); hint recipes return instructions and install nothing.
 * Host-access gated at the router; MCP confirmation applies to
 * agent-initiated calls through the standard gate.
 */
export async function installLanguageServer(
  definition: LanguageServerDefinition,
  workspaceRoot: string,
): Promise<InstallResult> {
  const recipe = definition.install;
  if (!recipe) {
    const resolved = resolveServerCommand(definition, workspaceRoot);
    return {
      serverId: definition.id,
      installed: Boolean(resolved),
      source: resolved?.source ?? null,
      version: resolved?.version ?? null,
      hint: `${definition.label} ships with the project/Dockflow; nothing to install.`,
    };
  }
  if (recipe.kind === 'hint') {
    const resolved = resolveServerCommand(definition, workspaceRoot);
    return {
      serverId: definition.id,
      installed: Boolean(resolved),
      source: resolved?.source ?? null,
      version: resolved?.version ?? null,
      hint: recipe.hint,
    };
  }
  const dir = managedServerDir(definition.id);
  await mkdir(dir, { recursive: true });
  await writeFile(
    path.join(dir, 'package.json'),
    `${JSON.stringify(
      {
        name: `dockflow-lsp-${definition.id}`,
        private: true,
        dependencies: { [recipe.package]: recipe.version },
      },
      null,
      2,
    )}\n`,
  );
  const proc = Bun.spawn([process.execPath, 'install', '--exact'], {
    cwd: dir,
    stdout: 'pipe',
    stderr: 'pipe',
  });
  const timeout = setTimeout(() => proc.kill(), INSTALL_TIMEOUT_MS);
  const [stdout, stderr, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]).finally(() => clearTimeout(timeout));
  if (code !== 0) {
    throw new Error(
      `Installing ${definition.label} (${recipe.package}@${recipe.version}) failed: ${(stderr || stdout).trim().slice(-500)}`,
    );
  }
  const resolved = resolveServerCommand(definition, workspaceRoot);
  return {
    serverId: definition.id,
    installed: Boolean(resolved),
    source: resolved?.source ?? null,
    version: resolved?.version ?? recipe.version,
  };
}
