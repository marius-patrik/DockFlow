import { getPreferencesHost } from './preferences-host/get-preferences-host';

export const prefetchContextMenuEditor = () => void getPreferencesHost().loadContextMenuEditor();
