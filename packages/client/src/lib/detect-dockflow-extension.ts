/** Extension detection stub: page global + shell global. */
export function detectDockflowExtension(): { present: boolean; version: string | null } {
  const extension = (window as { __dockflowExtension?: { version?: string | undefined } })
    .__dockflowExtension;
  return { present: Boolean(extension), version: extension?.version ?? null };
}
