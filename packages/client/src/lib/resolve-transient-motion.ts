import { TRANSIENT_MOTIONS, type TransientMotion } from './transient-motion';

/** Resolve an untrusted setting value; junk falls back to the layer default. */
export function resolveTransientMotion(value: unknown, fallback: TransientMotion): TransientMotion {
  return TRANSIENT_MOTIONS.includes(value as TransientMotion)
    ? (value as TransientMotion)
    : fallback;
}
