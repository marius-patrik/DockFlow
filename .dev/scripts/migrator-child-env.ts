/** Child env for drizzle-kit: session lock/RLS contract via PGOPTIONS. */
export function migratorChildEnv(
  env: Record<string, string | undefined>,
): Record<string, string | undefined> {
  const contract = '-c lock_timeout=5000 -c row_security=off';
  const existing = env.PGOPTIONS?.trim();
  return { ...env, PGOPTIONS: existing ? `${existing} ${contract}` : contract };
}
