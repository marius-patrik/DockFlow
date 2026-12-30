import { daemonState, daemons } from './run-cli';

export function daemonInfo(userId: string) {
  const proc = daemons.get(userId);
  const state = daemonState.get(userId);
  return {
    running: Boolean(proc && proc.exitCode === null),
    restarts: state?.restarts ?? 0,
    uptimeMs: state && proc?.exitCode === null ? Date.now() - state.startedAt : null,
    socks5: state ? `socks5://127.0.0.1:${state.socks5Port}` : null,
  };
}
