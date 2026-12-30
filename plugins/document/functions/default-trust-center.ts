import type { TrustCenter } from './macros';

export function defaultTrustCenter(): TrustCenter {
  return {
    level: 'disable-with-notification',
    trustedDocuments: [],
    trustedLocations: [],
    trustedPublishers: [],
  };
}
