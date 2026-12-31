/** Resolved `search.*` settings (VS Code §28) for the Search view. */
export interface SearchSettings {
  /** Default files-to-exclude glob list (`search.exclude`). */
  exclude: string;
  /** Honour .gitignore/.ignore (`search.useIgnoreFiles`). */
  useIgnoreFiles: boolean;
  /** Follow symlinks (`search.followSymlinks`). */
  followSymlinks: boolean;
  /** Uppercase in the query forces case-sensitive (`search.smartCase`). */
  smartCase: boolean;
  /** Seed the input from the selection on focus (`search.seedOnFocus`). */
  seedOnFocus: boolean;
}

/** Stock Dockflow defaults; profiles ship differing values as data. */
export const SEARCH_SETTINGS_DEFAULTS: SearchSettings = {
  exclude: '',
  useIgnoreFiles: true,
  followSymlinks: false,
  smartCase: false,
  seedOnFocus: false,
};

/**
 * Resolve raw settings values (junk/missing → stock defaults). The
 * exclude list is bounded like the server input cap.
 */
export function resolveSearchSettings(raw: {
  exclude?: unknown;
  useIgnoreFiles?: unknown;
  followSymlinks?: unknown;
  smartCase?: unknown;
  seedOnFocus?: unknown;
}): SearchSettings {
  return {
    exclude:
      typeof raw.exclude === 'string'
        ? raw.exclude.slice(0, 500)
        : SEARCH_SETTINGS_DEFAULTS.exclude,
    useIgnoreFiles:
      typeof raw.useIgnoreFiles === 'boolean'
        ? raw.useIgnoreFiles
        : SEARCH_SETTINGS_DEFAULTS.useIgnoreFiles,
    followSymlinks:
      typeof raw.followSymlinks === 'boolean'
        ? raw.followSymlinks
        : SEARCH_SETTINGS_DEFAULTS.followSymlinks,
    smartCase:
      typeof raw.smartCase === 'boolean' ? raw.smartCase : SEARCH_SETTINGS_DEFAULTS.smartCase,
    seedOnFocus:
      typeof raw.seedOnFocus === 'boolean' ? raw.seedOnFocus : SEARCH_SETTINGS_DEFAULTS.seedOnFocus,
  };
}
