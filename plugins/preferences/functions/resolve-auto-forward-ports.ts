/** Remote auto port forwarding; VS Code default on. */
export function resolveAutoForwardPorts(value: unknown): boolean {
  return value !== false;
}
