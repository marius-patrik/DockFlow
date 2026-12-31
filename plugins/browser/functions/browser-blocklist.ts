/**
 * Small built-in ad/tracker domain blocklist for the Browser panel.
 * Shared by the server (fetch transport + wisp hostname_blacklist) and the
 * client (sent to the service worker for intercept-level blocking).
 * Matching is suffix-based: a listed domain blocks itself and subdomains.
 * This is intentionally a short, high-confidence list, not a full filter
 * list; a real list (EasyList) can be layered in later via settings.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

export const BROWSER_BLOCKED_DOMAINS: readonly string[] = [
  'doubleclick.net',
  'googlesyndication.com',
  'googleadservices.com',
  'google-analytics.com',
  'googletagmanager.com',
  'adservice.google.com',
  'ads.yahoo.com',
  'analytics.yahoo.com',
  'connect.facebook.net',
  'graph.facebook.com',
  'ads.twitter.com',
  'analytics.twitter.com',
  'ads.linkedin.com',
  'px.ads.linkedin.com',
  'bat.bing.com',
  'ads.microsoft.com',
  'amazon-adsystem.com',
  'adnxs.com',
  'adsrvr.org',
  'adform.net',
  'criteo.com',
  'criteo.net',
  'taboola.com',
  'outbrain.com',
  'scorecardresearch.com',
  'quantserve.com',
  'hotjar.com',
  'fullstory.com',
  'mixpanel.com',
  'segment.io',
  'segment.com',
  'amplitude.com',
  'mouseflow.com',
  'smartlook.com',
  'clarity.ms',
  'mc.yandex.ru',
  'metrika.yandex.ru',
  'adroll.com',
  'rubiconproject.com',
  'pubmatic.com',
  'openx.net',
  'casalemedia.com',
  'contextweb.com',
  'yieldmo.com',
  'sharethrough.com',
  'teads.tv',
  'moatads.com',
  'adsafeprotected.com',
  'doubleverify.com',
  'zedo.com',
  'advertising.com',
  'adtech.de',
  'smartadserver.com',
  'lijit.com',
  'sovrn.com',
  '33across.com',
  'gumgum.com',
  'indexexchange.com',
  'triplelift.com',
  'spotxchange.com',
  'serving-sys.com',
  'flashtalking.com',
  'everesttech.net',
  'demdex.net',
  'omtrdc.net',
  '2o7.net',
  'krxd.net',
  'bluekai.com',
  'exelator.com',
  'agkn.com',
  'rlcdn.com',
  'turn.com',
  'mathtag.com',
  'rfihub.com',
  'bidswitch.net',
  'stickyadstv.com',
  'improvedigital.com',
  'smaato.net',
  'inmobi.com',
  'unityads.unity3d.com',
  'applovin.com',
  'vungle.com',
  'chartboost.com',
  'adjust.com',
  'appsflyer.com',
  'branch.io',
  'kochava.com',
  'singular.net',
];

/** Extra hostnames (exact or suffix) commonly used only for tracking. */
export const BROWSER_BLOCKED_HOSTNAMES: readonly string[] = [
  'analytics.tiktok.com',
  'ads.tiktok.com',
  'business-api.tiktok.com',
  'pixel.facebook.com',
  'tr.snapagent.com',
  'ct.pinterest.com',
  'analytics.pinterest.com',
  'ads.pinterest.com',
  'analytics.reddit.com',
  'events.reddit.com',
  'ads.reddit.com',
  'analytics.quora.com',
  'px.owneriq.net',
  'bat.bing.com',
];

export const ALL_BLOCKED: readonly string[] = [
  ...BROWSER_BLOCKED_DOMAINS,
  ...BROWSER_BLOCKED_HOSTNAMES,
];

/** True when `hostname` is a blocked domain or a subdomain of one. */
export function isBlockedHostname(hostname: string, extra: readonly string[] = []): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (!host) return false;
  for (const domain of [...ALL_BLOCKED, ...extra]) {
    const blocked = domain.toLowerCase();
    if (host === blocked || host.endsWith(`.${blocked}`)) return true;
  }
  return false;
}

/** Regexes for wisp-js `options.hostname_blacklist`. */
export function blocklistRegexes(extra: readonly string[] = []): RegExp[] {
  return [...ALL_BLOCKED, ...extra].map(
    (domain) => new RegExp(`(^|\\.)${domain.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
  );
}

/** True when the URL's hostname is blocked (unparseable URLs are not). */
export function isBlockedUrl(url: string, extra: readonly string[] = []): boolean {
  try {
    return isBlockedHostname(new URL(url).hostname, extra);
  } catch (error) {
    ignoreCaughtError(
      'check blocked url',
      error,
      'an unparseable URL is the invalid-input outcome',
    );
    return false;
  }
}
