import { ccLicenceBadge } from '@/lib/cc-licence-badge';
import { httpsUrl } from './music-remote-sources-https-url';

/** Licence badge + deed link: CC parser first, public domain next. */
export function licenceDisplay(licence: string): { badge: string | null; url: string | null } {
  const cc = ccLicenceBadge(licence);
  if (cc) return cc;
  if (/publicdomain|public domain|no known copyright/i.test(licence)) {
    return { badge: 'Public domain', url: 'https://creativecommons.org/publicdomain/mark/1.0/' };
  }
  return { badge: null, url: httpsUrl(licence) };
}
