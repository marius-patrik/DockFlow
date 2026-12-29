/** Per-site permissions the Browser panel can actually enforce. */
export const SITE_PERMISSION_KEYS = [
  'popups',
  'downloads',
  'autofill',
  'camera',
  'microphone',
  'geolocation',
  'clipboard',
  'fullscreen',
  'autoplay',
] as const;

export type SitePermissionKey = (typeof SITE_PERMISSION_KEYS)[number];
export type SitePermissions = Record<SitePermissionKey, boolean>;

/** Defaults: page capabilities on, device sensors off until allowed. */
export const DEFAULT_SITE_PERMISSIONS: SitePermissions = {
  popups: true,
  downloads: true,
  autofill: true,
  camera: false,
  microphone: false,
  geolocation: false,
  clipboard: false,
  fullscreen: true,
  autoplay: true,
};
