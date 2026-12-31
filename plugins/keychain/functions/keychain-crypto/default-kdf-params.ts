import type { KdfParams } from '../keychain-types';

export const DEFAULT_KDF_PARAMS: KdfParams = {
  algorithm: 'argon2id',
  t: 3,
  m: 64 * 1024,
  p: 1,
  dkLen: 32,
  version: 1,
};
