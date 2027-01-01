/**
 * The bundle version a Tauri updater signature was made for, from the
 * minisign trusted comment (`timestamp:...\tfile:...\tversion:0.1.7915`)
 * inside the base64-wrapped `.sig`. Null when the signature carries
 * no version (e.g. the host-manifest signature) or does not decode.
 */
export function signatureVersion(signature: string): string | null {
  let text: string;
  try {
    text = Buffer.from(signature.trim(), 'base64').toString('utf8');
  } catch {
    return null;
  }
  const trusted = /^trusted comment:.*$/m.exec(text)?.[0];
  if (!trusted) return null;
  return /(?:^|\t)version:(\d+\.\d+\.\d+)(?:\t|$)/.exec(trusted)?.[1] ?? null;
}
