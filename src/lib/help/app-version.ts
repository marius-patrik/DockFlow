import packageJson from '../../../package.json';

/**
 * Single source for the app version shown in Settings, About,
 * diagnostics and the app-version shell element: package.json.
 * Bump the release there only (docs/plans/app-version-display.md).
 */
export const APP_VERSION: string = packageJson.version;
