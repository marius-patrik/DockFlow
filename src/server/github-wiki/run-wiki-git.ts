import { execFile } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { WIKI_ROOT } from './wiki-constants';
import { wikiGitBinary } from './wiki-git-binary';

export interface GitResult {
  stdout: string;
  stderr: string;
  ok: boolean;
}

export async function runWikiGit(
  args: string[],
  options: { cwd?: string; token?: string } = {},
): Promise<GitResult> {
  const askpass = path.join(WIKI_ROOT, '.askpass.sh');
  if (options.token) {
    await mkdir(WIKI_ROOT, { recursive: true });
    await writeFile(
      askpass,
      '#!/bin/sh\ncase "$1" in *sername*) echo x-access-token ;; *) echo "$DOCKFLOW_GH_TOKEN" ;; esac\n',
      { encoding: 'utf8', mode: 0o700 },
    );
    // Keep cached clones (and the askpass helper) out of the repo.
    await writeFile(path.join(WIKI_ROOT, '.gitignore'), '*\n', 'utf8').catch(() => undefined);
  }
  return new Promise((resolve) => {
    execFile(
      wikiGitBinary(),
      args,
      {
        cwd: options.cwd,
        timeout: 120_000,
        maxBuffer: 16 * 1024 * 1024,
        env: {
          ...process.env,
          GIT_TERMINAL_PROMPT: '0',
          ...(options.token ? { GIT_ASKPASS: askpass, DOCKFLOW_GH_TOKEN: options.token } : {}),
        },
      },
      (error, stdout, stderr) => {
        resolve({ stdout: stdout ?? '', stderr: stderr ?? '', ok: !error });
      },
    );
  });
}
