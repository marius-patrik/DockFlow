import { fireAndForget } from '@/lib/caught-error/fire-and-forget';

export const prefetchJsonView = () => {
  fireAndForget('preload monaco editor module', import('@monaco-editor/react'));
  fireAndForget('preload monaco module', import('@dockflow/plugin-code/functions/monaco'));
};
