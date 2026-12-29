/**
 * How an explicit Tailscale update apply runs for each install mode:
 * managed installs re-download the latest checksum-verified static
 * binaries (the same path as install), system installs run the CLI's
 * own updater, and a missing client has nothing to update.
 */
export type TailscaleUpdateAction = 'managed-reinstall' | 'cli-update' | 'not-installed';

export function resolveTailscaleUpdateAction(
  mode: 'managed' | 'system' | 'none',
): TailscaleUpdateAction {
  if (mode === 'managed') return 'managed-reinstall';
  if (mode === 'system') return 'cli-update';
  return 'not-installed';
}
