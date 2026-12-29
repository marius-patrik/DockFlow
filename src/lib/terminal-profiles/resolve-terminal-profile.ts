import type { TerminalProfile } from './parse-terminal-profiles';

export interface ResolvedTerminalLaunch {
  /** Profile name when a profile supplied the launch, else null. */
  profileName: string | null;
  shell: string;
  args: string[];
  /** Profile working directory; empty = workspace root. */
  cwd: string;
  /** Profile environment additions for local terminals. */
  env: Record<string, string>;
}

/**
 * Launch resolution precedence: explicit panel-menu pick, then the
 * `terminal.defaultProfile` name, then the plain `terminal.shell`
 * setting, then empty (server default shell). Unknown profile names
 * fall through instead of failing.
 */
export function resolveTerminalLaunch(input: {
  profiles: TerminalProfile[];
  pickedProfile?: string | null | undefined;
  defaultProfile?: unknown;
  shellSetting?: unknown;
}): ResolvedTerminalLaunch {
  const byName = (name: unknown) =>
    typeof name === 'string' && name.trim()
      ? input.profiles.find((profile) => profile.name === name.trim())
      : undefined;
  const profile = byName(input.pickedProfile) ?? byName(input.defaultProfile);
  if (profile) {
    return {
      profileName: profile.name,
      shell: profile.path,
      args: profile.args,
      cwd: profile.cwd,
      env: profile.env,
    };
  }
  const shell = typeof input.shellSetting === 'string' ? input.shellSetting.trim() : '';
  return { profileName: null, shell, args: [], cwd: '', env: {} };
}
