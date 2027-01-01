/**
 * Verify a signed host update manifest before trusting it
 * (`.agents/requirements/update-and-version-switching.md`, D1).
 *
 *   bun .dev/scripts/verify-host-update-manifest.ts \
 *     --manifest host-manifest.json \
 *     --signature host-manifest.json.sig \
 *     [--channel stable] [--version 0.1.4120]
 *
 * The signature is minisign (`.dev/scripts/minisign-verify.ts`)
 * made by the same key that signs client updater bundles; the
 * public key defaults to the shipped `plugins.updater.pubkey` in
 * `apps/native/tauri.conf.json`. Self-hosters running their own
 * signing key override it with `--pubkey <base64-or-file>` or
 * `DOCKFLOW_UPDATE_PUBKEY`. Verification covers the exact manifest
 * bytes, the trusted comment, the manifest schema, and — when
 * given — the expected channel/version, so a manifest for another
 * channel or an older release cannot be substituted silently.
 * Exit 0 prints the verified identity; exit 1 names the failure.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseHostUpdateManifest } from './parse-host-update-manifest';
import { verifyMinisignSignature } from './verify-minisign-signature';

function option(args: string[], name: string): string | undefined {
  const at = args.indexOf(name);
  return at === -1 ? undefined : args[at + 1];
}

function resolvePubkey(args: string[]): string {
  const explicit = option(args, '--pubkey') ?? process.env.DOCKFLOW_UPDATE_PUBKEY;
  if (explicit) {
    return existsSync(explicit) ? readFileSync(explicit, 'utf8') : explicit;
  }
  const configPath = path.resolve(option(args, '--tauri-config') ?? 'apps/native/tauri.conf.json');
  const config = JSON.parse(readFileSync(configPath, 'utf8')) as {
    plugins?: { updater?: { pubkey?: string } };
  };
  const pubkey = config.plugins?.updater?.pubkey;
  if (!pubkey) throw new Error(`no plugins.updater.pubkey in ${configPath}`);
  return pubkey;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  try {
    const manifestPath = option(args, '--manifest');
    const signaturePath = option(args, '--signature');
    if (!manifestPath || !signaturePath) {
      throw new Error(
        'usage: --manifest <host-manifest.json> --signature <host-manifest.json.sig>',
      );
    }
    const manifestBytes = readFileSync(path.resolve(manifestPath));
    const { keyId, trustedComment } = verifyMinisignSignature({
      message: manifestBytes,
      signature: readFileSync(path.resolve(signaturePath), 'utf8'),
      publicKey: resolvePubkey(args),
    });
    const manifest = parseHostUpdateManifest(JSON.parse(manifestBytes.toString('utf8')));
    const channel = option(args, '--channel');
    if (channel && manifest.channel !== channel) {
      throw new Error(`manifest channel ${manifest.channel} is not the expected ${channel}`);
    }
    const version = option(args, '--version');
    if (version && manifest.version !== version) {
      throw new Error(`manifest version ${manifest.version} is not the expected ${version}`);
    }
    console.log(
      `host-update-manifest verified: ${manifest.channel} ${manifest.tag} ` +
        `(${manifest.version}, sha ${manifest.sha.slice(0, 12)}, ` +
        `${Object.keys(manifest.assets).length} asset(s), key ${keyId}, ${trustedComment})`,
    );
  } catch (error) {
    console.error(
      `host-update-manifest verification failed: ${error instanceof Error ? error.message : error}`,
    );
    process.exit(1);
  }
}
