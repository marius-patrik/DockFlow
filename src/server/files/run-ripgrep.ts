import { execFile } from 'node:child_process';
import { rgPath } from '@vscode/ripgrep';

export function runRipgrep(args: string[], root: string): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      rgPath,
      args,
      { cwd: root, maxBuffer: 16 * 1024 * 1024, timeout: 30_000 },
      (error, stdout) => {
        // ripgrep exits 1 when there are no matches; that is not an error.
        if (error && (error as { code?: number | string }).code !== 1 && stdout === '') {
          reject(error);
          return;
        }
        resolve(stdout);
      },
    );
  });
}
