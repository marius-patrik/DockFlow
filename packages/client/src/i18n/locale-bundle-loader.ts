/**
 * Locale bundle loading with re-registration. The sign-in dialog is a
 * lazy chunk and the desktop client updates under a long-lived session
 * (HMR, no reload), so component code can arrive newer than the locale
 * bundle registered at session start — a newly added key then renders
 * raw (`accountSecurity.passkeyElsewhere`) even though it exists in
 * the shipped locale. `load` keeps the one-shot registration for the
 * normal path; `reload`/`reloadLoaded` re-import and re-register so a
 * hot-updated or missing-key-triggered refresh picks up new strings.
 * Form follows function.
 */

export type LocaleBundle = Record<string, unknown>;
export type LocaleLoader = () => Promise<{ default: LocaleBundle }>;
export type LocaleRegister = (code: string, bundle: LocaleBundle) => void;

export interface LocaleBundleLoader {
  /** Register the locale once; later calls are no-ops. */
  load: (code: string) => Promise<void>;
  /** Re-import and re-register, replacing the registered strings. */
  reload: (code: string) => Promise<void>;
  /** Reload every locale registered so far (hot update / recovery). */
  reloadLoaded: () => Promise<void>;
  loadedCodes: () => string[];
}

export function createLocaleBundleLoader(
  loaders: Record<string, LocaleLoader>,
  register: LocaleRegister,
): LocaleBundleLoader {
  const loaded = new Set<string>();

  async function reload(code: string): Promise<void> {
    const load = loaders[code];
    if (!load) return;
    const bundle = await load();
    register(code, bundle.default);
    loaded.add(code);
  }

  return {
    async load(code: string): Promise<void> {
      if (!loaded.has(code)) await reload(code);
    },
    reload,
    async reloadLoaded(): Promise<void> {
      await Promise.all([...loaded].map((code) => reload(code)));
    },
    loadedCodes: () => [...loaded],
  };
}
