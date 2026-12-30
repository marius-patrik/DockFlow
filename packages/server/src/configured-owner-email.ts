export function configuredOwnerEmail(): string | null {
  return (
    (
      process.env.DOCKFLOW_OWNER_EMAIL ??
      process.env.ASSISTANT_BRIDGE_EMAIL ??
      process.env.PERCY_BRIDGE_EMAIL
    )
      ?.trim()
      .toLowerCase() ?? null
  );
}
