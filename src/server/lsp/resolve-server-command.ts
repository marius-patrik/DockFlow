import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { WORKSPACE_ROOT } from '../workspace-path';
import type { LanguageServerDefinition } from './registry';

export interface ResolvedServerCommand {
  command: string[];
  /** Where the server binary came from, for Settings/status display. */
  source: string;
  version: string | null;
}

function typescriptVersionIn(root: string): string | null {
  try {
    const pkg = JSON.parse(
      readFileSync(path.join(root, 'node_modules', 'typescript', 'package.json'), 'utf8'),
    ) as { version?: string };
    return pkg.version ?? null;
  } catch {
    return null;
  }
}

/**
 * Command for a registry server in a workspace (local host, slice 1;
 * SSH spawn is slice 4). TypeScript: the project's own compiler via
 * `tsc --lsp --stdio` when it is >= 7 (TS 7 dropped tsserver.js);
 * otherwise Dockflow's bundled TypeScript 7 serves the workspace —
 * exactly one TS server per workspace either way.
 */
export function resolveServerCommand(
  definition: LanguageServerDefinition,
  workspaceRoot: string,
): ResolvedServerCommand | null {
  if (definition.id !== 'typescript') return null;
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
