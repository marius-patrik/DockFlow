import { clipboardProviders } from './clipboard-providers';
import type { ClipboardContextProvider } from './clipboard-types';

export function findClipboardProvider(target: EventTarget | null): ClipboardContextProvider | null {
  let element = target as Element | null;
  while (element) {
    const provider = clipboardProviders.get(element);
    if (provider) return provider;
    element = element.parentElement;
  }
  return null;
}
