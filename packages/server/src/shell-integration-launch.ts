import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { BASH_HOOK, FISH_HOOK, type ShellIntegrationLaunch, ZSH_HOOK } from './shell-integration';

export function shellIntegrationLaunch(shell: string): ShellIntegrationLaunch {
  const env: Record<string, string> = { DOCKFLOW_SHELL_INTEGRATION: '1' };
  const base = path.basename(shell);
  if (base !== 'bash' && base !== 'zsh' && base !== 'fish') {
    return { args: [], env, cleanup: () => {} };
  }
  const dir = mkdtempSync(path.join(tmpdir(), 'dockflow-shell-integration-'));
  const cleanup = () => {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      // Temp dir already gone; nothing to clean.
    }
  };
  try {
    if (base === 'bash') {
      const initFile = path.join(dir, 'bashrc');
      writeFileSync(initFile, '[ -f "$HOME/.bashrc" ] && . "$HOME/.bashrc"\n' + BASH_HOOK, 'utf8');
      return { args: ['--init-file', initFile], env, cleanup };
    }
    if (base === 'zsh') {
      writeFileSync(
        path.join(dir, '.zshrc'),
        '[ -f "$HOME/.zshenv" ] && . "$HOME/.zshenv"\n' +
          '[ -f "$HOME/.zshrc" ] && . "$HOME/.zshrc"\n' +
          ZSH_HOOK,
        'utf8',
      );
      return { args: [], env: { ...env, ZDOTDIR: dir }, cleanup };
    }
    cleanup();
    return { args: ['--init-command', FISH_HOOK], env, cleanup: () => {} };
  } catch {
    cleanup();
    return { args: [], env, cleanup: () => {} };
  }
}
