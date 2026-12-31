/**
 * A `tailscale` command on PATH is not necessarily the Tailscale
 * client (other tools ship the same name). The real client's
 * `tailscale version` prints a bare semver first line; anything else
 * means Dockflow must not drive that binary as Tailscale.
 */
export function isTailscaleVersionOutput(stdout: string): boolean {
  const first = stdout.trim().split('\n')[0]?.trim() ?? '';
  return /^\d+\.\d+\.\d+(?:[-+].*)?$/.test(first);
}
