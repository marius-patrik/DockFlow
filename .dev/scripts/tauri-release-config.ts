/**
 * Tauri `--config` override for release builds (TODO 111), composed
 * from whichever signing secrets exist so unsigned builds stay
 * unsigned and signed builds need no committed cert material:
 * - `TAURI_SIGNING_PRIVATE_KEY` set -> updater artifacts are created
 *   and signed (the committed config keeps them off so local
 *   `tauri build` works without the key).
 * - `WINDOWS_CERTIFICATE_THUMBPRINT` set (cert imported by the
 *   workflow) -> Authenticode signing with RFC 3161 timestamping, so
 *   signatures stay valid after the certificate expires.
 * Prints the JSON override, or nothing when neither applies.
 */
export function tauriReleaseConfig(env: Record<string, string | undefined>): string {
  const bundle: Record<string, unknown> = {};
  if (env['TAURI_SIGNING_PRIVATE_KEY']) bundle['createUpdaterArtifacts'] = true;
  const thumbprint = env['WINDOWS_CERTIFICATE_THUMBPRINT'];
  if (thumbprint) {
    bundle['windows'] = {
      certificateThumbprint: thumbprint,
      digestAlgorithm: 'sha256',
      timestampUrl: 'http://timestamp.digicert.com',
    };
  }
  return Object.keys(bundle).length === 0 ? '' : JSON.stringify({ bundle });
}

if (import.meta.main) {
  const config = tauriReleaseConfig(process.env);
  if (config) console.log(config);
}
