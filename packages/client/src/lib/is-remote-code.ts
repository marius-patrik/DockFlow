import { REMOTE_CODE_PATTERN } from './video-extensions';

export function isRemoteCode(value: unknown): value is string {
  return typeof value === 'string' && REMOTE_CODE_PATTERN.test(value);
}
