import { SECRET_PATH_PREFIXES, SECRET_PATHS } from './idempotency';

export function idempotencyRefusalReason(path: string): string | null {
  if (SECRET_PATHS.has(path) || SECRET_PATH_PREFIXES.some((prefix) => path.startsWith(prefix))) {
    return `idempotency keys are not accepted for ${path}: its response may carry secret material and is never stored for replay`;
  }
  return null;
}
