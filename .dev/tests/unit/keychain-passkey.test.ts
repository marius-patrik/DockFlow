import { describe, expect, test } from 'bun:test';
import { base64UrlToBytes } from '@dockflow/plugin-keychain/functions/keychain-crypto';
import {
  buildPasskeyInjectionScript,
  createPasskeyCredential,
  ecdsaRawToDer,
  getPasskeyAssertion,
  isKeychainBridgeMessage,
  parseAuthenticatorData,
} from '@dockflow/plugin-keychain/functions/keychain-passkey';

describe('passkey authenticator (barrel)', () => {
  test('create then assert round-trips with counter increment', async () => {
    const created = await createPasskeyCredential({
      rpId: 'example.com',
      rpName: 'Example',
      userHandle: 'dXNlcg',
      userName: 'user',
      userDisplayName: 'User',
      challenge: 'Y2hhbGxlbmdl',
      origin: 'https://example.com',
    });
    const parsed = parseAuthenticatorData(base64UrlToBytes(created.authenticatorData));
    expect(parsed.counter).toBe(0);
    expect(parsed.credentialId).not.toBeNull();
    expect(created.payload.counter).toBe(0);

    const assertion = await getPasskeyAssertion(created.payload, {
      rpId: 'example.com',
      challenge: 'Y2hhbGxlbmdlMg',
      origin: 'https://example.com',
      allowCredentialIds: [created.credentialId],
    });
    expect(assertion.counter).toBe(1);
    expect(assertion.credentialId).toBe(created.credentialId);
    const assertionData = parseAuthenticatorData(base64UrlToBytes(assertion.authenticatorData));
    expect(assertionData.counter).toBe(1);
    expect(assertionData.credentialId).toBeNull();
  });

  test('assertion refuses a credential for another RP', async () => {
    const created = await createPasskeyCredential({
      rpId: 'example.com',
      rpName: 'Example',
      userHandle: 'dXNlcg',
      userName: 'user',
      userDisplayName: 'User',
      challenge: 'Y2hhbGxlbmdl',
      origin: 'https://example.com',
    });
    expect(
      getPasskeyAssertion(created.payload, {
        rpId: 'other.example',
        challenge: 'Y2hhbGxlbmdl',
        origin: 'https://other.example',
        allowCredentialIds: [],
      }),
    ).rejects.toThrow('not other.example');
  });

  test('ecdsaRawToDer strips leading zeros and pads high-bit integers', () => {
    const raw = new Uint8Array(64);
    raw[1] = 0x80;
    raw[63] = 0x01;
    const der = ecdsaRawToDer(raw);
    expect(der[0]).toBe(0x30);
    expect(der[2]).toBe(0x02);
    // r = 0x80 followed by 30 zero bytes -> 0x00 pad + 31 bytes
    expect(der[3]).toBe(32);
    expect(der[4]).toBe(0);
    expect(der[5]).toBe(0x80);
  });
});

describe('bridge protocol (barrel)', () => {
  test('isKeychainBridgeMessage accepts only well-formed messages', () => {
    expect(
      isKeychainBridgeMessage({
        source: 'dockflow-keychain',
        id: 'abc',
        kind: 'passkey-get',
        request: {},
      }),
    ).toBe(true);
    expect(
      isKeychainBridgeMessage({ source: 'evil', id: 'abc', kind: 'passkey-get', request: {} }),
    ).toBe(false);
    expect(
      isKeychainBridgeMessage({
        source: 'dockflow-keychain',
        id: '',
        kind: 'passkey-get',
        request: {},
      }),
    ).toBe(false);
    expect(isKeychainBridgeMessage(null)).toBe(false);
  });

  test('injection script pins the parent origin', () => {
    const script = buildPasskeyInjectionScript('https://dockflow.example');
    expect(script).toContain('"https://dockflow.example"');
    expect(script).toContain('dockflow-keychain-host');
  });
});
