import { describe, expect, test } from 'bun:test';
import {
  buildOtpAuthUri,
  defaultOtpConfig,
  formatOtpCode,
  isValidSecret,
  normalizeSecret,
  otpCode,
  otpRemainingMs,
  parseOtpAuthUri,
  parseOtpInput,
  verifyOtpCode,
} from '@dockflow/plugin-keychain/functions/keychain-otp';

const SECRET = 'JBSWY3DPEHPK3PXP';

describe('secret handling', () => {
  test('normalizeSecret strips separators, uppercases and pads', () => {
    expect(normalizeSecret('jbsw y3dp-ehpk 3pxp')).toBe(SECRET);
    expect(normalizeSecret('JBSWY3DP')).toBe('JBSWY3DP');
    expect(normalizeSecret('JBSWY3DPE')).toBe('JBSWY3DPE=======');
  });

  test('isValidSecret requires decodable base32 of at least 16 chars', () => {
    expect(isValidSecret(SECRET)).toBe(true);
    expect(isValidSecret('JBSWY3DP')).toBe(false);
    expect(isValidSecret('not!base32!secret!')).toBe(false);
  });
});

describe('otpCode', () => {
  test('TOTP is deterministic for a fixed timestamp', () => {
    const config = defaultOtpConfig({ secret: SECRET });
    expect(otpCode(config, 1_700_000_000_000)).toBe(otpCode(config, 1_700_000_000_000));
    expect(otpCode(config, 1_700_000_000_000)).toMatch(/^\d{6}$/);
    expect(otpRemainingMs(config, 1_700_000_000_000)).toBeGreaterThan(0);
  });

  test('HOTP uses the counter and has no remaining time', () => {
    const config = defaultOtpConfig({ kind: 'hotp', secret: SECRET, counter: 1 });
    expect(otpCode(config)).toMatch(/^\d{6}$/);
    expect(otpCode(config)).not.toBe(otpCode({ ...config, counter: 2 }));
    expect(otpRemainingMs(config)).toBe(0);
  });

  test('formatOtpCode groups halves', () => {
    expect(formatOtpCode('123456')).toBe('123 456');
    expect(formatOtpCode('12345678')).toBe('1234 5678');
  });
});

describe('otpauth URIs', () => {
  test('build/parse round-trips', () => {
    const config = defaultOtpConfig({
      secret: SECRET,
      issuer: 'Example',
      label: 'alice@example.com',
      digits: 7,
      period: 60,
      algorithm: 'SHA256',
    });
    const parsed = parseOtpAuthUri(buildOtpAuthUri(config));
    expect(parsed).toMatchObject({
      kind: 'totp',
      secret: SECRET,
      issuer: 'Example',
      digits: 7,
      period: 60,
      algorithm: 'SHA256',
    });
  });

  test('parseOtpInput accepts URIs and bare secrets, rejects junk', () => {
    expect(parseOtpInput(`otpauth://totp/X?secret=${SECRET}`)?.secret).toBe(SECRET);
    expect(parseOtpInput(SECRET, 'fallback')).toMatchObject({
      secret: SECRET,
      label: 'fallback',
    });
    expect(parseOtpInput('')).toBeNull();
    expect(parseOtpInput('otpauth://totp/X?secret=!!!')).toBeNull();
    expect(parseOtpInput('hello')).toBeNull();
  });
});

describe('verifyOtpCode (enrolment test code)', () => {
  const at = 1_700_000_000_000;

  test('current TOTP code matches, grouped spaces ignored', () => {
    const config = defaultOtpConfig({ secret: SECRET });
    const code = otpCode(config, at);
    expect(verifyOtpCode(config, code, at)).toEqual({ status: 'match', offset: 0 });
    expect(verifyOtpCode(config, formatOtpCode(code), at)).toEqual({
      status: 'match',
      offset: 0,
    });
  });

  test('neighbouring TOTP steps match for clock skew, older codes mismatch', () => {
    const config = defaultOtpConfig({ secret: SECRET });
    const step = config.period * 1000;
    expect(verifyOtpCode(config, otpCode(config, at - step), at)).toEqual({
      status: 'match',
      offset: -1,
    });
    expect(verifyOtpCode(config, otpCode(config, at + step), at)).toEqual({
      status: 'match',
      offset: 1,
    });
    expect(verifyOtpCode(config, otpCode(config, at - 5 * step), at)).toEqual({
      status: 'mismatch',
    });
  });

  test('HOTP checks the current counter without advancing it', () => {
    const config = defaultOtpConfig({ kind: 'hotp', secret: SECRET, counter: 3 });
    expect(verifyOtpCode(config, otpCode(config), at)).toEqual({ status: 'match', offset: 0 });
    expect(verifyOtpCode(config, otpCode({ ...config, counter: 4 }), at)).toEqual({
      status: 'mismatch',
    });
    expect(config.counter).toBe(3);
  });

  test('blank entry mismatches and an undecodable secret is named', () => {
    const config = defaultOtpConfig({ secret: SECRET });
    expect(verifyOtpCode(config, '  ', at)).toEqual({ status: 'mismatch' });
    expect(verifyOtpCode({ ...config, secret: '!!!' }, '123456', at)).toEqual({
      status: 'invalid-secret',
    });
  });
});
