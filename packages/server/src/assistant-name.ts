/** Display name for the bridged assistant, per-install configurable. */
export function assistantName(): string {
  return process.env.DOCKFLOW_ASSISTANT_NAME?.trim() || 'Assistant';
}
