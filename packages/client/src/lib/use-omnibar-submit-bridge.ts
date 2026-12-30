import { useEffect } from 'react';
import { submitBridges } from './omnibar';

/** Child view registers its submit handler for a panel (latest wins). */
export function useOmnibarSubmitBridge(panelId: string, handler: ((value: string) => void) | null) {
  useEffect(() => {
    if (!handler) return;
    submitBridges.set(panelId, handler);
    return () => {
      if (submitBridges.get(panelId) === handler) submitBridges.delete(panelId);
    };
  });
}
