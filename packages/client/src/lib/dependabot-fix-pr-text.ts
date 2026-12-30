export function dependabotFixPrText(input: {
  alertNumber: number;
  packageName: string;
  ecosystem: string;
  manifestPath: string;
  vulnerableRange: string | null;
  patchedVersion: string;
  from: string;
  to: string;
  summary: string | null;
  ghsaId: string | null;
  cveId: string | null;
}): { title: string; body: string } {
  const title = `Bump ${input.packageName} from ${input.from} to ${input.to}`;
  const lines = [
    `Fixes Dependabot alert #${input.alertNumber}: ${input.summary ?? input.packageName}`,
    '',
    `- Package: \`${input.packageName}\` (${input.ecosystem})`,
    `- Manifest: \`${input.manifestPath}\``,
    input.vulnerableRange ? `- Vulnerable: \`${input.vulnerableRange}\`` : null,
    `- Patched in: \`${input.patchedVersion}\``,
    input.ghsaId ? `- Advisory: ${input.ghsaId}` : null,
    input.cveId ? `- CVE: ${input.cveId}` : null,
    '',
    'Created from Dockflow. Lockfiles are not regenerated here; ' + 'install/CI will refresh them.',
  ].filter((line): line is string => line !== null);
  return { title, body: lines.join('\n') };
}
