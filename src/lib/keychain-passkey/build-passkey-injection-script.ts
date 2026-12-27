import { KEYCHAIN_HOST_SOURCE, KEYCHAIN_MESSAGE_SOURCE } from './bridge-protocol';

/**
 * Page-side injection script: overrides `navigator.credentials.create/get`
 * for public-key requests, forwards them to the parent frame, and rebuilds
 * a PublicKeyCredential-shaped object from the parent's answer. Non-WebAuthn
 * calls fall through to the native implementation. Evaluate in the page
 * (main world) before the site's login code runs.
 */
export function buildPasskeyInjectionScript(parentOrigin: string): string {
  const trustedParentOrigin = JSON.stringify(parentOrigin);
  return `(() => {
  if (window.__dockflowKeychainInjected) return;
  window.__dockflowKeychainInjected = true;
  const b64url = (buf) => {
    const bytes = new Uint8Array(buf);
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  };
  const fromB64url = (value) => {
    const base64 = value.replaceAll('-', '+').replaceAll('_', '/');
    const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
  };
  const pending = new Map();
  window.addEventListener('message', (event) => {
    if (event.origin !== ${trustedParentOrigin}) return;
    if (event.source !== window.parent && event.source !== window.opener) return;
    const data = event.data;
    if (!data || data.source !== '${KEYCHAIN_HOST_SOURCE}') return;
    const entry = pending.get(data.id);
    if (!entry) return;
    pending.delete(data.id);
    if (data.ok) entry.resolve(data.result);
    else entry.reject(new DOMException(data.error || 'Keychain request denied', 'NotAllowedError'));
  });
  const ask = (kind, request) => new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    pending.set(id, { resolve, reject });
    const target = window.parent !== window ? window.parent : window.opener;
    if (!target) { pending.delete(id); reject(new DOMException('No Dockflow parent frame', 'NotAllowedError')); return; }
    target.postMessage({ source: '${KEYCHAIN_MESSAGE_SOURCE}', id, kind, request }, ${trustedParentOrigin});
    setTimeout(() => {
      if (pending.delete(id)) reject(new DOMException('Keychain request timed out', 'NotAllowedError'));
    }, 120000);
  });
  const nativeCreate = navigator.credentials.create.bind(navigator.credentials);
  const nativeGet = navigator.credentials.get.bind(navigator.credentials);
  navigator.credentials.create = async (options) => {
    const publicKey = options && options.publicKey;
    if (!publicKey) return nativeCreate(options);
    const result = await ask('passkey-create', {
      rpId: (publicKey.rp && publicKey.rp.id) || location.hostname,
      rpName: (publicKey.rp && publicKey.rp.name) || location.hostname,
      userHandle: b64url(publicKey.user.id),
      userName: publicKey.user.name || '',
      userDisplayName: publicKey.user.displayName || publicKey.user.name || '',
      challenge: b64url(publicKey.challenge),
      origin: location.origin,
    });
    return {
      id: result.credentialId,
      rawId: fromB64url(result.credentialId),
      type: 'public-key',
      authenticatorAttachment: 'platform',
      response: {
        clientDataJSON: fromB64url(result.clientDataJSON),
        attestationObject: fromB64url(result.attestationObject),
        getTransports: () => result.transports || ['internal'],
        getAuthenticatorData: () => fromB64url(result.authenticatorData),
        getPublicKeyAlgorithm: () => result.publicKeyAlgorithm,
        getPublicKey: () => null,
      },
      getClientExtensionResults: () => ({}),
    };
  };
  navigator.credentials.get = async (options) => {
    const publicKey = options && options.publicKey;
    if (!publicKey) return nativeGet(options);
    const result = await ask('passkey-get', {
      rpId: publicKey.rpId || location.hostname,
      challenge: b64url(publicKey.challenge),
      origin: location.origin,
      allowCredentialIds: (publicKey.allowCredentials || []).map((entry) => b64url(entry.id)),
    });
    return {
      id: result.credentialId,
      rawId: fromB64url(result.credentialId),
      type: 'public-key',
      authenticatorAttachment: 'platform',
      response: {
        clientDataJSON: fromB64url(result.clientDataJSON),
        authenticatorData: fromB64url(result.authenticatorData),
        signature: fromB64url(result.signature),
        userHandle: result.userHandle ? fromB64url(result.userHandle) : null,
      },
      getClientExtensionResults: () => ({}),
    };
  };
})();`;
}
