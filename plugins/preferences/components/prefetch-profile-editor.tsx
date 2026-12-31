import { getPreferencesHost } from './preferences-host/get-preferences-host';

export const prefetchProfileEditor = () => void getPreferencesHost().loadProfileStackEditor();
