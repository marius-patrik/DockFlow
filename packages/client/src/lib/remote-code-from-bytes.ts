import { REMOTE_CODE_ALPHABET } from './video-extensions';

export function remoteCodeFromBytes(bytes: Uint8Array): string {
  let code = '';
  for (let index = 0; index < 8; index++)
    code += REMOTE_CODE_ALPHABET[(bytes[index] ?? index) % REMOTE_CODE_ALPHABET.length];
  return code;
}
