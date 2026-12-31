import path from 'node:path';

/** Tracked filenames that are credentials by themselves. */
export function credentialFilenameRule(filePath: string): string | null {
  const base = path.posix.basename(filePath);
  if (/^\.env(\..+)?$/.test(base) && !/\.(example|sample|template)$/.test(base)) {
    return 'tracked-env-file';
  }
  if (/^(id_rsa|id_ed25519|id_ecdsa|credentials\.json)$/.test(base)) {
    return 'tracked-credential-file';
  }
  if (/\.(pem|key|p12|pfx)$/.test(base)) return 'tracked-credential-file';
  return null;
}
