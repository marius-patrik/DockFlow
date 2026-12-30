import type { SitePermissions } from '@dockflow/plugin-browser/functions/browser-permissions/site-permission-keys';

/** Permissions-Policy `allow` value for the proxied page iframe. */
export function iframeAllow(permissions: SitePermissions): string {
  const features: string[] = [];
  if (permissions.autoplay) features.push('autoplay');
  if (permissions.fullscreen) features.push('fullscreen');
  if (permissions.camera) features.push('camera');
  if (permissions.microphone) features.push('microphone');
  if (permissions.geolocation) features.push('geolocation');
  if (permissions.clipboard) features.push('clipboard-write');
  return features.join('; ');
}
