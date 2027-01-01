/**
 * macOS signing gate for release builds (issue #1944;
 * .agents/requirements/release-assets.md). An unsigned/unnotarised
 * Tauri bundle is not merely "warned about" by Gatekeeper: the app is
 * only linker ad-hoc signed with unsealed resources, so a quarantined
 * download is refused as "damaged and should be moved to the Trash".
 * macOS client assets therefore publish only when the full Apple
 * Developer ID + notarisation secret set below is configured:
 * - none configured -> macOS client jobs are withheld from the
 *   matrix (other platforms still release; notes say so),
 * - some configured -> the release fails early naming the missing
 *   secrets (a partial set is a misconfiguration, never a silent
 *   unsigned build),
 * - all configured -> macOS builds sign, notarise, staple and are
 *   verified by .dev/scripts/verify-macos-bundle.ts before upload.
 *
 * This module is the one definition of the required secret names and
 * of the client build matrix; release.yml derives both from here.
 * Secret values are only ever tested for presence, never printed.
 *
 * Usage:
 *   bun .dev/scripts/apple-signing.ts --github-output
 *     Writes apple_signing + client_matrix to $GITHUB_OUTPUT.
 *   bun .dev/scripts/apple-signing.ts --require
 *     Exit 1 naming every missing secret unless all are present.
 */

/** Every secret a signed + notarised macOS client build needs. */
export const APPLE_SIGNING_SECRETS = [
  'APPLE_CERTIFICATE', // base64 Developer ID Application .p12
  'APPLE_CERTIFICATE_PASSWORD', // password of that .p12
  'APPLE_SIGNING_IDENTITY', // "Developer ID Application: Name (TEAMID)"
  'APPLE_ID', // Apple ID email for notarisation
  'APPLE_PASSWORD', // app-specific password for that Apple ID
  'APPLE_TEAM_ID', // 10-character Apple Developer team id
] as const;

export interface AppleSigningStatus {
  /** All six secrets present: macOS client assets may publish. */
  configured: boolean;
  /** No secret present: macOS client assets are withheld. */
  absent: boolean;
  /** Names of the secrets that are not present (never values). */
  missing: string[];
}

export function appleSigningStatus(env: Record<string, string | undefined>): AppleSigningStatus {
  const missing = APPLE_SIGNING_SECRETS.filter((name) => !env[name]);
  return {
    configured: missing.length === 0,
    absent: missing.length === APPLE_SIGNING_SECRETS.length,
    missing: [...missing],
  };
}

export interface ClientMatrixEntry {
  label: string;
  runner: string;
  target: string;
  bundles: string;
}

/** The client build matrix; macOS entries exist only when signed. */
export function clientMatrix(appleSigningConfigured: boolean): ClientMatrixEntry[] {
  const macos: ClientMatrixEntry[] = appleSigningConfigured
    ? [
        {
          label: 'macos-arm64',
          // Cross-compile: arm64 macOS runners queue-starve (15m cancel x2);
          // Intel runner builds aarch64 target fine.
          runner: 'macos-15-intel',
          target: 'aarch64-apple-darwin',
          bundles: 'dmg,app',
        },
        {
          label: 'macos-x64',
          runner: 'macos-15-intel',
          target: 'x86_64-apple-darwin',
          bundles: 'dmg,app',
        },
      ]
    : [];
  return [
    ...macos,
    {
      label: 'windows-x64',
      runner: 'windows-2025',
      target: 'x86_64-pc-windows-msvc',
      bundles: 'nsis,msi',
    },
    {
      label: 'windows-arm64',
      runner: 'windows-11-arm',
      target: 'aarch64-pc-windows-msvc',
      bundles: 'nsis,msi',
    },
    {
      label: 'linux-x64',
      runner: 'ubuntu-24.04',
      target: 'x86_64-unknown-linux-gnu',
      bundles: 'deb,rpm,appimage',
    },
    {
      label: 'linux-arm64',
      runner: 'ubuntu-24.04-arm',
      target: 'aarch64-unknown-linux-gnu',
      bundles: 'deb,rpm,appimage',
    },
  ];
}

/** One-line explanation naming what is missing and what to add. */
export function appleSigningProblem(status: AppleSigningStatus): string {
  return (
    `Apple signing secrets missing: ${status.missing.join(', ')}. ` +
    'macOS client assets need a paid Apple Developer account: a ' +
    'Developer ID Application certificate exported as .p12 ' +
    '(APPLE_CERTIFICATE base64 + APPLE_CERTIFICATE_PASSWORD), its ' +
    'identity string (APPLE_SIGNING_IDENTITY), and notarisation ' +
    'credentials (APPLE_ID, app-specific APPLE_PASSWORD, APPLE_TEAM_ID).'
  );
}

if (import.meta.main) {
  const status = appleSigningStatus(process.env);
  if (process.argv.includes('--require')) {
    if (!status.configured) {
      console.error(`apple-signing: ${appleSigningProblem(status)}`);
      console.error(
        'apple-signing: refusing to build an unsigned macOS client ' +
          '(Gatekeeper refuses it as damaged).',
      );
      process.exit(1);
    }
    console.log('apple-signing: all Apple signing secrets present.');
  } else if (process.argv.includes('--github-output')) {
    if (!status.configured && !status.absent) {
      console.error(`apple-signing: partial configuration. ${appleSigningProblem(status)}`);
      process.exit(1);
    }
    if (status.absent) {
      console.log(
        '::warning title=macOS client withheld::No Apple signing ' +
          'secrets configured, so macOS client assets are withheld ' +
          'from this release instead of shipping a DMG Gatekeeper ' +
          `refuses as damaged. ${appleSigningProblem(status)}`,
      );
    }
    const lines = [
      `apple_signing=${status.configured}`,
      `client_matrix=${JSON.stringify(clientMatrix(status.configured))}`,
    ];
    const outputFile = process.env.GITHUB_OUTPUT;
    if (outputFile) {
      const { appendFileSync } = await import('node:fs');
      appendFileSync(outputFile, `${lines.join('\n')}\n`);
    } else {
      console.log(lines.join('\n'));
    }
  } else {
    console.error('usage: apple-signing.ts --github-output | --require');
    process.exit(2);
  }
}
