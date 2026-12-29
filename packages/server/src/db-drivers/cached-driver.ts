import { createDriver } from './create-driver';
import { driverCache } from './driver-cache';
import type { ConnectionConfig, Driver } from './driver-types';

export function cachedDriver(key: string, config: ConnectionConfig): Driver {
  const existing = driverCache.get(key);
  if (existing) return existing;
  const driver = createDriver(config);
  driverCache.set(key, driver);
  return driver;
}
