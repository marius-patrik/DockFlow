import type { LocationKind } from './music-residency';
import type { CopyMovePlan } from './music-residency-depth';

/** Validated copy/move between residencies; execution is transport. */
export function copyMovePlan(input: {
  fromKind: LocationKind;
  toKind: LocationKind;
  sizeBytes?: number | null | undefined;
  serverBytes?: number | null | undefined;
  quotaBytes?: number | null | undefined;
  deviceOnline?: boolean | undefined;
}): CopyMovePlan {
  const direction =
    input.fromKind === 'client' && input.toKind === 'server'
      ? 'client-to-server'
      : input.fromKind === 'server' && input.toKind === 'client'
        ? 'server-to-client'
        : 'unsupported';
  const reasons: string[] = [];
  if (direction === 'unsupported')
    reasons.push(`Copying from ${input.fromKind} to ${input.toKind} is not supported`);
  if (
    direction === 'client-to-server' &&
    input.quotaBytes != null &&
    input.sizeBytes != null &&
    (input.serverBytes ?? 0) + input.sizeBytes > input.quotaBytes
  )
    reasons.push('Server quota would be exceeded');
  if (direction === 'server-to-client' && input.deviceOnline === false)
    reasons.push('Target device is offline; the copy queues until it returns');
  const steps =
    direction === 'client-to-server'
      ? ['hash-source', 'chunked-upload', 'verify-hash', 'register-server-copy']
      : direction === 'server-to-client'
        ? ['queue-for-device', 'download-original', 'verify-hash', 'register-client-copy']
        : [];
  return {
    allowed: reasons.length === 0,
    direction,
    steps,
    reasons,
    requiresDeviceOnline: direction !== 'unsupported',
    verifyHash: direction !== 'unsupported',
  };
}
