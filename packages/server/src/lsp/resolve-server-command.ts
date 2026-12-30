import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { WORKSPACE_ROOT } from '../workspace-path';
import { managedServerDir } from './managed-server-dir';
import type { LanguageServerDefinition } from './registry';

export interface ResolvedServerCommand {
  command: string[];
  /** Where the server binary came from, for Settings/status display. */
  source: string;
  version: string | null;
}

function packageVersionIn(dir: string, packageName: string): string | null {
  try {
    const pkg = JSON.parse(
      readFileSync(path.join(dir, 'node_modules', packageName, 'package.json'), 'utf8'),
    ) as { version?: string | undefined };
    return pkg.version ?? null;
  } catch (error) {
    ignoreCaughtError(
      'package version in in resolve server command',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return null;
  }
}

function typescriptVersionIn(root: string): string | null {
  return packageVersionIn(root, 'typescript');
}

function resolveTypeScript(workspaceRoot: string): ResolvedServerCommand | null {
  const projectVersion = typescriptVersionIn(workspaceRoot);
  const projectTsc = path.join(workspaceRoot, 'node_modules', 'typescript', 'bin', 'tsc');
  if (projectVersion && Number.parseInt(projectVersion, 10) >= 7 && existsSync(projectTsc)) {
    return {
      command: [process.execPath, projectTsc, '--lsp', '--stdio'],
      source: 'project typescript',
      version: projectVersion,
    };
  }
  const bundledTsc = path.join(WORKSPACE_ROOT, 'node_modules', 'typescript', 'bin', 'tsc');
  if (existsSync(bundledTsc)) {
    return {
      command: [process.execPath, bundledTsc, '--lsp', '--stdio'],
      source: projectVersion
        ? `bundled typescript (project has ${projectVersion})`
        : 'bundled typescript',
      version: typescriptVersionIn(WORKSPACE_ROOT),
    };
  }
  return null;
}

/**
 * Command for a registry server in a workspace (local host; SSH spawn
 * is slice 4). Generic resolution, in order: workspace-local
 * (node_modules/.bin, .venv/bin) -> Dockflow-managed install ->
 * Dockflow-bundled dependency -> PATH. TypeScript keeps its
 * project-compiler logic: `tsc --lsp --stdio` when the project is
 * >= 7 (TS 7 dropped tsserver.js), bundled TS 7 otherwise — exactly
 * one TS server per workspace either way.
 */
export function resolveServerCommand(
  definition: LanguageServerDefinition,
  workspaceRoot: string,
): ResolvedServerCommand | null {
  if (definition.id === 'typescript') return resolveTypeScript(workspaceRoot);
  for (const candidate of definition.commands) {
    const places: Array<{ dir: string; source: string }> = [
      { dir: path.join(workspaceRoot, 'node_modules', '.bin'), source: 'workspace node_modules' },
      { dir: path.join(workspaceRoot, '.venv', 'bin'), source: 'workspace .venv' },
      {
        dir: path.join(managedServerDir(definition.id), 'node_modules', '.bin'),
        source: 'managed install',
      },
      { dir: path.join(WORKSPACE_ROOT, 'node_modules', '.bin'), source: 'bundled with Dockflow' },
    ];
    for (const place of places) {
      const binPath = path.join(place.dir, candidate.bin);
      if (existsSync(binPath)) {
        const version =
          definition.install?.kind === 'npm'
            ? packageVersionIn(path.dirname(path.dirname(place.dir)), definition.install.package)
            : null;
        return { command: [binPath, ...candidate.args], source: place.source, version };
      }
    }
    const onPath = Bun.which(candidate.bin);
    if (onPath) return { command: [onPath, ...candidate.args], source: 'PATH', version: null };
  }
  return null;
}
