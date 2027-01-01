import { definePlugin } from '@dockflow/lib/plugin';

/**
 * Keychain plugin server entry (Cordis, issue #570): the panel and
 * procedures load through the existing host registrations; this
 * entry is the lifecycle handle the generated plugin index enables
 * and disables. Catalogue projection rides the kernel-services
 * row; until then apply registers no contributions and core boots
 * with the plugin absent.
 */
export default definePlugin({
  name: 'keychain',
  apply: () => undefined,
});
