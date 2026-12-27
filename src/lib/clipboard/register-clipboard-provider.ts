import { clipboardProviders } from './clipboard-providers';
import type { ClipboardContextProvider } from './clipboard-types';

export function registerClipboardProvider(
  element: Element,
  provider: ClipboardContextProvider,
): () => void {
  clipboardProviders.set(element, provider);
  return () => {
    if (clipboardProviders.get(element) === provider) clipboardProviders.delete(element);
  };
}
