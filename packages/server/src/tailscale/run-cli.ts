export interface CliResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export const daemons = new Map<string, ReturnType<typeof Bun.spawn>>();

export const daemonState = new Map<
  string,
  { restarts: number; startedAt: number; socks5Port: number }
>();
