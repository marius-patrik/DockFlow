import { omitUndefined } from '@dockflow/lib/omit-undefined';
import { argon2idAsync } from '@noble/hashes/argon2.js';
import type { KdfParams } from '../keychain-types';
import { utf8 } from './utf8';

export async function deriveKek(
  password: string,
  salt: Uint8Array,
  params: KdfParams,
  onProgress?: (progress: number) => void,
): Promise<Uint8Array> {
  return argon2idAsync(
    utf8(password),
    salt,
    omitUndefined({
      t: params.t,
      m: params.m,
      p: params.p,
      dkLen: params.dkLen,
      onProgress,
    }),
  );
}
