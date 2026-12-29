import type { ClipboardContextProvider } from './clipboard-types';

/** Provider registry keyed by the DOM subtree each provider owns. */
export const clipboardProviders = new WeakMap<Element, ClipboardContextProvider>();
