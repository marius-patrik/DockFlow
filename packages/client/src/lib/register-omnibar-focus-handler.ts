import { focusHandlers } from './omnibar';

/** Omnibar placements register how to focus their input; returns unregister. */
export function registerOmnibarFocusHandler(handler: () => void): () => void {
  focusHandlers.push(handler);
  return () => {
    const index = focusHandlers.indexOf(handler);
    if (index >= 0) focusHandlers.splice(index, 1);
  };
}
