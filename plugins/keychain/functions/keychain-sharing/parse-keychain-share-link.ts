export function parseKeychainShareLink(hash: string): { token: string; shareKey: string } | null {
  const match = hash.match(/keychain-share=([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)/);
  return match ? { token: match[1] as string, shareKey: match[2] as string } : null;
}
