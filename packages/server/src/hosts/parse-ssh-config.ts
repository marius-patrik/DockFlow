export interface SshConfigHost {
  alias: string;
  hostname: string;
  username: string | null;
  port: number;
  identityFile: string | null;
  proxyJump: string | null;
}

/** Parse an account ssh config's Host blocks (wildcards/option-like aliases skipped). */
export function parseSshConfig(text: string): SshConfigHost[] {
  const hosts: SshConfigHost[] = [];
  let current: SshConfigHost[] = [];
  for (const rawLine of text.split('\n')) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) continue;
    const match = /^(\S+)[\s=]+(.+)$/.exec(line);
    if (!match) continue;
    const key = match[1]!.toLowerCase();
    const value = match[2]!.trim();
    if (key === 'host') {
      current = value
        .split(/\s+/)
        .filter(
          (alias) =>
            !alias.includes('*') &&
            !alias.includes('?') &&
            !alias.startsWith('!') &&
            !alias.startsWith('-'),
        )
        .map((alias) => ({
          alias,
          hostname: alias,
          username: null,
          port: 22,
          identityFile: null,
          proxyJump: null,
        }));
      hosts.push(...current);
      continue;
    }
    for (const host of current) {
      if (key === 'hostname') host.hostname = value;
      else if (key === 'user') host.username = value;
      else if (key === 'port') host.port = Number(value) || 22;
      else if (key === 'identityfile') host.identityFile = value;
      else if (key === 'proxyjump') host.proxyJump = value;
    }
  }
  return hosts;
}
