/**
 * Keychain smoke test: `bun run .dev/scripts/keychain-smoke.ts`
 *
 * Covers vault encrypt/decrypt round-trip, wrong-password failure,
 * recovery-key unwrap, RFC 4226/6238 OTP vectors, and passkey
 * attestation parsing + assertion signature verification.
 * Uses cheap Argon2id parameters so it runs in well under a second.
 */

import {
  base64UrlToBytes,
  buildEncryptedExport,
  createVault,
  decryptItemPayload,
  encryptItemPayload,
  generatePassphrase,
  generatePassword,
  openEncryptedExport,
  parseRecoveryKey,
  passwordStrength,
  unlockVault,
  unlockVaultWithRecoveryKey,
} from '@dockflow/plugin-keychain/functions/keychain-crypto';
import { otpCode, parseOtpAuthUri } from '@dockflow/plugin-keychain/functions/keychain-otp';
import {
  createPasskeyCredential,
  getPasskeyAssertion,
  parseAuthenticatorData,
} from '@dockflow/plugin-keychain/functions/keychain-passkey';
import type { KdfParams, LoginPayload } from '@dockflow/plugin-keychain/functions/keychain-types';
import { Decoder, decode } from 'cbor-x';

let failures = 0;
function check(name: string, condition: boolean, detail = '') {
  console.log(`${condition ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!condition) failures++;
}

const CHEAP_KDF: KdfParams = {
  algorithm: 'argon2id',
  t: 1,
  m: 8 * 1024,
  p: 1,
  dkLen: 32,
  version: 1,
};

// --- vault lifecycle -----------------------------------------------------------
const created = await createVault('correct horse battery staple', CHEAP_KDF);
check(
  'recovery key format',
  /^[0-9A-Z]{4}(-[0-9A-Z]{4}){7}$/.test(created.recoveryKeyDisplay),
  created.recoveryKeyDisplay,
);
check('recovery key parses', parseRecoveryKey(created.recoveryKeyDisplay).length === 20);
check(
  'recovery key tolerant parse',
  Buffer.from(
    parseRecoveryKey(created.recoveryKeyDisplay.toLowerCase().replaceAll('-', ' ')),
  ).equals(Buffer.from(parseRecoveryKey(created.recoveryKeyDisplay))),
);

const unlocked = await unlockVault(created.record, 'correct horse battery staple');
check('unlock with password', Buffer.from(unlocked).equals(Buffer.from(created.vaultKey)));

let wrongPasswordThrew = false;
try {
  await unlockVault(created.record, 'wrong password');
} catch {
  wrongPasswordThrew = true;
}
check('wrong password fails', wrongPasswordThrew);

const recovered = unlockVaultWithRecoveryKey(created.record, created.recoveryKeyDisplay);
check('unlock with recovery key', Buffer.from(recovered).equals(Buffer.from(created.vaultKey)));

let wrongRecoveryThrew = false;
try {
  unlockVaultWithRecoveryKey(created.record, 'AAAA-AAAA-AAAA-AAAA-AAAA-AAAA-AAAA-AAAA');
} catch {
  wrongRecoveryThrew = true;
}
check('wrong recovery key fails', wrongRecoveryThrew);

// --- item encryption -------------------------------------------------------------
const payload: LoginPayload = {
  password: 's3cret!',
  notes: 'héllo wörld 🔐',
  totp: {
    kind: 'totp',
    secret: 'JBSWY3DPEHPK3PXP',
    issuer: 'Example',
    label: 'alice',
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    counter: 0,
  },
};
const itemId = crypto.randomUUID();
const ciphertext = encryptItemPayload(created.vaultKey, itemId, 'login', payload);
check('ciphertext hides plaintext', !ciphertext.includes('s3cret'));
const decrypted = decryptItemPayload(created.vaultKey, itemId, 'login', ciphertext) as LoginPayload;
check('item round-trip', JSON.stringify(decrypted) === JSON.stringify(payload));
const ciphertext2 = encryptItemPayload(created.vaultKey, itemId, 'login', payload);
check('unique nonce per encryption', ciphertext !== ciphertext2);
let transplantThrew = false;
try {
  decryptItemPayload(created.vaultKey, crypto.randomUUID(), 'login', ciphertext);
} catch {
  transplantThrew = true;
}
check('AAD binds item id (transplant fails)', transplantThrew);

// --- encrypted export --------------------------------------------------------------
const exported = await buildEncryptedExport(
  created.vaultKey,
  [
    {
      id: itemId,
      type: 'login',
      title: 'Example',
      username: 'alice',
      urls: ['https://example.com'],
      folder: '',
      tags: [],
      favourite: false,
      encryptedPayload: ciphertext,
    },
  ],
  'export-password-123',
  CHEAP_KDF,
);
const exportKey = await openEncryptedExport(exported, 'export-password-123');
check('export unwrap', Buffer.from(exportKey).equals(Buffer.from(created.vaultKey)));

// --- generator + strength ------------------------------------------------------------
const generated = generatePassword({
  length: 24,
  lowercase: true,
  uppercase: true,
  digits: true,
  symbols: true,
  avoidAmbiguous: true,
});
check(
  'generator length + charsets',
  generated.length === 24 &&
    /[a-z]/.test(generated) &&
    /[A-Z]/.test(generated) &&
    /[0-9]/.test(generated),
  generated,
);
// Regression: the 948-word list exceeds single-byte rejection sampling;
// generatePassphrase used to loop forever (code review critical #5).
const passphrase = generatePassphrase(6);
check(
  'passphrase generates 6 words and terminates',
  passphrase.split('-').length === 6 &&
    passphrase.split('-').every((word) => /^[a-z]+$/.test(word)),
  passphrase,
);
check(
  'passphrase word count + separator honoured',
  generatePassphrase(3, ' ').split(' ').length === 3,
);
check('strength: common password capped', passwordStrength('password').score === 0);
check('strength: generated is strong', passwordStrength(generated).score >= 3);

// --- OTP RFC vectors -------------------------------------------------------------------
// RFC 4226 Appendix D: secret "12345678901234567890" (ASCII), 6 digits.
const hotpSecret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'; // base32 of the ASCII secret
const rfc4226 = [
  '755224',
  '287082',
  '359152',
  '969429',
  '338314',
  '254676',
  '287922',
  '162583',
  '399871',
  '520489',
];
const hotpOk = rfc4226.every(
  (expected, counter) =>
    otpCode({
      kind: 'hotp',
      secret: hotpSecret,
      issuer: '',
      label: '',
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
      counter,
    }) === expected,
);
check('RFC 4226 HOTP vectors', hotpOk);

// RFC 6238 Appendix B: SHA-1, 8 digits, period 30.
const rfc6238: Array<[number, string]> = [
  [59_000, '94287082'],
  [1_111_111_109_000, '07081804'],
  [1_111_111_111_000, '14050471'],
  [1_234_567_890_000, '89005924'],
  [2_000_000_000_000, '69279037'],
  [20_000_000_000_000, '65353130'],
];
const totpOk = rfc6238.every(
  ([timestamp, expected]) =>
    otpCode(
      {
        kind: 'totp',
        secret: hotpSecret,
        issuer: '',
        label: '',
        algorithm: 'SHA1',
        digits: 8,
        period: 30,
        counter: 0,
      },
      timestamp,
    ) === expected,
);
check('RFC 6238 TOTP vectors (SHA-1)', totpOk);

const parsedUri = parseOtpAuthUri(
  'otpauth://totp/Example:alice%40example.com?secret=JBSWY3DPEHPK3PXP&issuer=Example&digits=7&period=60&algorithm=SHA256',
);
check(
  'otpauth URI parse',
  parsedUri.issuer === 'Example' &&
    parsedUri.digits === 7 &&
    parsedUri.period === 60 &&
    parsedUri.algorithm === 'SHA256',
);

// --- passkey authenticator ---------------------------------------------------------------
const credential = await createPasskeyCredential({
  rpId: 'example.com',
  rpName: 'Example',
  userHandle: 'dXNlci0x',
  userName: 'alice@example.com',
  userDisplayName: 'Alice',
  challenge: 'Y2hhbGxlbmdl',
  origin: 'https://example.com',
});
const attestation = decode(base64UrlToBytes(credential.attestationObject)) as {
  fmt: string;
  attStmt: Record<string, unknown>;
  authData: Uint8Array;
};
check(
  'attestation fmt none',
  attestation.fmt === 'none' && Object.keys(attestation.attStmt).length === 0,
);

const parsed = parseAuthenticatorData(new Uint8Array(attestation.authData));
check('authData flags UP|UV|AT', parsed.flags === 0x45, `0x${parsed.flags.toString(16)}`);
check('authData counter 0', parsed.counter === 0);
check('authData AAGUID zero', parsed.aaguid?.every((byte) => byte === 0) === true);
check(
  'authData credential id matches',
  parsed.credentialId !== null &&
    Buffer.from(parsed.credentialId).equals(Buffer.from(base64UrlToBytes(credential.credentialId))),
);
const rpIdHash = new Uint8Array(
  await crypto.subtle.digest('SHA-256', new TextEncoder().encode('example.com')),
);
check('authData RP ID hash', Buffer.from(parsed.rpIdHash).equals(Buffer.from(rpIdHash)));

const cose = new Decoder({ mapsAsObjects: false }).decode(
  parsed.cosePublicKeyBytes as Uint8Array,
) as Map<number, unknown>;
check(
  'COSE key ES256/P-256',
  cose.get(1) === 2 &&
    cose.get(3) === -7 &&
    cose.get(-1) === 1 &&
    (cose.get(-2) as Uint8Array).length === 32 &&
    (cose.get(-3) as Uint8Array).length === 32,
);

const clientData = JSON.parse(
  new TextDecoder().decode(base64UrlToBytes(credential.clientDataJSON)),
) as { type: string; challenge: string; origin: string };
check(
  'clientDataJSON create',
  clientData.type === 'webauthn.create' &&
    clientData.challenge === 'Y2hhbGxlbmdl' &&
    clientData.origin === 'https://example.com',
);

// Assertion: sign, then verify DER signature with the public key.
const assertion = await getPasskeyAssertion(credential.payload, {
  rpId: 'example.com',
  challenge: 'YW5vdGhlci1jaGFsbGVuZ2U',
  origin: 'https://example.com',
  allowCredentialIds: [credential.credentialId],
});
check('assertion counter increments', assertion.counter === 1);
const assertionAuthData = base64UrlToBytes(assertion.authenticatorData);
const parsedAssertion = parseAuthenticatorData(assertionAuthData);
check(
  'assertion authData flags UP|UV, counter 1',
  parsedAssertion.flags === 0x05 &&
    parsedAssertion.counter === 1 &&
    assertionAuthData.length === 37,
);

// DER -> raw r||s for WebCrypto verification.
function derToRaw(der: Uint8Array): Uint8Array {
  let offset = 2; // SEQUENCE + length (short form for P-256)
  const readInteger = (): Uint8Array => {
    const length = der[offset + 1]!;
    let value = der.slice(offset + 2, offset + 2 + length);
    offset += 2 + length;
    while (value.length > 32) value = value.slice(1);
    const padded = new Uint8Array(32);
    padded.set(value, 32 - value.length);
    return padded;
  };
  const r = readInteger();
  const s = readInteger();
  return new Uint8Array([...r, ...s]);
}

const publicKey = await crypto.subtle.importKey(
  'jwk',
  credential.payload.publicKeyJwk,
  { name: 'ECDSA', namedCurve: 'P-256' },
  false,
  ['verify'],
);
const clientDataHash = new Uint8Array(
  await crypto.subtle.digest('SHA-256', base64UrlToBytes(assertion.clientDataJSON) as BufferSource),
);
const signedBytes = new Uint8Array([...assertionAuthData, ...clientDataHash]);
const verified = await crypto.subtle.verify(
  { name: 'ECDSA', hash: 'SHA-256' },
  publicKey,
  derToRaw(base64UrlToBytes(assertion.signature)) as BufferSource,
  signedBytes as BufferSource,
);
check('assertion signature verifies', verified);

let wrongRpThrew = false;
try {
  await getPasskeyAssertion(credential.payload, {
    rpId: 'evil.example',
    challenge: 'Y2hhbGxlbmdl',
    origin: 'https://evil.example',
    allowCredentialIds: [],
  });
} catch {
  wrongRpThrew = true;
}
check('assertion rejects wrong RP', wrongRpThrew);

console.log(
  failures === 0 ? '\nAll keychain smoke checks passed.' : `\n${failures} checks FAILED.`,
);
process.exit(failures === 0 ? 0 : 1);
