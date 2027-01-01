/**
 * Sign, notarise, staple and verify the macOS client bundle before
 * it is collected as a release asset (issue #1944;
 * .agents/requirements/release-assets.md). Tauri signs + notarises +
 * staples the .app when the APPLE_* secrets exist, but leaves the
 * .dmg unsigned; this script closes that gap and then proves the
 * result the way Gatekeeper will judge it:
 * - codesign --verify --deep --strict on the .app,
 * - Developer ID Application authority, matching team, hardened
 *   runtime, sealed resources, bound Info.plist (never ad-hoc),
 * - spctl --assess (execute) on the .app, stapler validate on both,
 * - codesign --verify + spctl --assess (open) on the .dmg.
 * Any failure exits 1 naming the check, so a bundle Gatekeeper would
 * call damaged never reaches a release. Secret values are passed to
 * notarytool via argv from the environment and never printed.
 *
 * Usage:
 *   bun .dev/scripts/verify-macos-bundle.ts --bundle-dir <dir>
 *     <dir> is the Tauri bundle dir (contains macos/*.app, dmg/*.dmg).
 */
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import path from 'node:path';

/**
 * Assess `codesign -dvvv` output for a distributable bundle. Returns
 * every problem found (empty = Developer ID signed, hardened,
 * sealed). Pure, unit-tested against the v7952-dev ad-hoc output.
 */
export function assessCodesignDetails(details: string, teamId: string): string[] {
  const problems: string[] = [];
  if (/^Signature=adhoc$/m.test(details)) problems.push('signature is ad-hoc');
  if (!/^Authority=Developer ID Application:/m.test(details)) {
    problems.push('no Developer ID Application authority');
  }
  if (!new RegExp(`^TeamIdentifier=${teamId}$`, 'm').test(details)) {
    problems.push(`TeamIdentifier is not ${teamId}`);
  }
  if (!/flags=0x[0-9a-f]*\([^)]*\bruntime\b/.test(details)) {
    problems.push('hardened runtime flag missing');
  }
  if (/^Sealed Resources=none$/m.test(details)) problems.push('resources are not sealed');
  if (/^Info\.plist=not bound$/m.test(details)) problems.push('Info.plist is not bound');
  return problems;
}

function run(command: string, args: string[]): { status: number; output: string } {
  const result = spawnSync(command, args, { encoding: 'utf8' });
  return {
    status: result.status ?? 1,
    output: `${result.stdout ?? ''}${result.stderr ?? ''}`,
  };
}

function check(label: string, command: string, args: string[]): string {
  const { status, output } = run(command, args);
  if (status !== 0) {
    console.error(`verify-macos-bundle: ${label} failed:\n${output.trim()}`);
    process.exit(1);
  }
  console.log(`verify-macos-bundle: ${label} ok`);
  return output;
}

function findOne(dir: string, suffix: string): string {
  const entries = readdirSync(dir).filter((entry) => entry.endsWith(suffix));
  if (entries.length !== 1) {
    console.error(
      `verify-macos-bundle: expected exactly one *${suffix} in ${dir}, found ${entries.length}`,
    );
    process.exit(1);
  }
  return path.join(dir, entries[0] as string);
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const at = args.indexOf('--bundle-dir');
  const bundleDir = at === -1 ? undefined : args[at + 1];
  if (!bundleDir) throw new Error('missing --bundle-dir');
  const identity = process.env.APPLE_SIGNING_IDENTITY;
  const appleId = process.env.APPLE_ID;
  const applePassword = process.env.APPLE_PASSWORD;
  const teamId = process.env.APPLE_TEAM_ID;
  if (!identity || !appleId || !applePassword || !teamId) {
    console.error(
      'verify-macos-bundle: APPLE_SIGNING_IDENTITY, APPLE_ID, ' +
        'APPLE_PASSWORD and APPLE_TEAM_ID must all be set (names only).',
    );
    process.exit(1);
  }

  const app = findOne(path.join(bundleDir, 'macos'), '.app');
  const dmg = findOne(path.join(bundleDir, 'dmg'), '.dmg');

  // The .app arrives signed + notarised + stapled by Tauri; the .dmg
  // does not, so sign, notarise and staple it here.
  check('sign dmg', 'codesign', ['--force', '--sign', identity, '--timestamp', dmg]);
  check('notarise dmg', 'xcrun', [
    'notarytool',
    'submit',
    dmg,
    '--apple-id',
    appleId,
    '--password',
    applePassword,
    '--team-id',
    teamId,
    '--wait',
  ]);
  check('staple dmg', 'xcrun', ['stapler', 'staple', dmg]);

  check('codesign verify app', 'codesign', ['--verify', '--deep', '--strict', app]);
  const details = check('codesign details app', 'codesign', ['-dvvv', app]);
  const problems = assessCodesignDetails(details, teamId);
  if (problems.length > 0) {
    console.error(
      `verify-macos-bundle: app is not distributable: ${problems.join('; ')}\n${details.trim()}`,
    );
    process.exit(1);
  }
  console.log('verify-macos-bundle: Developer ID + hardened runtime + sealed resources ok');
  check('spctl assess app', 'spctl', ['--assess', '--type', 'execute', '-vv', app]);
  check('stapler validate app', 'xcrun', ['stapler', 'validate', app]);
  check('codesign verify dmg', 'codesign', ['--verify', dmg]);
  check('spctl assess dmg', 'spctl', [
    '--assess',
    '--type',
    'open',
    '--context',
    'context:primary-signature',
    '-vv',
    dmg,
  ]);
  check('stapler validate dmg', 'xcrun', ['stapler', 'validate', dmg]);
  console.log('verify-macos-bundle: app + dmg signed, notarised, stapled, Gatekeeper-clean');
}
