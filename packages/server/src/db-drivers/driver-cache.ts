import type { Driver } from './driver-types';

/** Cached drivers keyed by connection identity. */
export const driverCache = new Map<string, Driver>();
