import { existsSync } from 'node:fs';
import path from 'node:path';
import { type SimpleGit, simpleGit } from 'simple-git';
import { workspaceRoot } from './workspace-root';

/** One simple-git instance per active-repo root (repo selector). */
const gitInstances = new Map<string, SimpleGit>();

export function gitInstanceForRoot(root: string = workspaceRoot): SimpleGit {
  let instance = gitInstances.get(root);
  if (!instance) {
    const bundled = path.join(workspaceRoot, 'node_modules', 'dugite', 'git', 'bin', 'git');
    instance = simpleGit({
      baseDir: root,
      binary: existsSync(bundled) ? bundled : 'git',
      allowEnvironment: ['GIT_TERMINAL_PROMPT'],
    }).env('GIT_TERMINAL_PROMPT', '0');
    gitInstances.set(root, instance);
  }
  return instance;
}
