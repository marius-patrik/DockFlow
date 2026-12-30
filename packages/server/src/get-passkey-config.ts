import { getServerConfig } from './get-server-config';
import { type PasskeyConfig, resolvePasskeyConfig } from './resolve-passkey-config';

// resolving validates env, so import stays side-effect free.
let passkeyConfigInstance: PasskeyConfig | undefined;

let passkeyConfigResolved = false;

export function getPasskeyConfig(): PasskeyConfig | undefined {
  if (!passkeyConfigResolved) {
    passkeyConfigInstance = resolvePasskeyConfig(process.env, getServerConfig());
    passkeyConfigResolved = true;
  }
  return passkeyConfigInstance;
}
