import { getPreferencesHost } from './preferences-host/get-preferences-host';

export const prefetchThemeEditor = () => void getPreferencesHost().loadThemeEditor();
