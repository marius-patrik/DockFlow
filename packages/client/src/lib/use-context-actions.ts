import { useEffect, useId, useRef } from 'react';
import { type ContextActionProvider, type ContextTargetType, providers } from './context-target';

/**
 * Register context actions for target types. The provider closure is
 * refreshed every render, so actions never capture stale state; the
 * registration is cleaned up on unmount. Return null to decline a
 * target (another mounted instance may own it).
 */
export function useContextActions(types: ContextTargetType[], provider: ContextActionProvider) {
  const instanceKey = useId();
  const latest = useRef(provider);
  latest.current = provider;
  const typesKey = types.join(',');
  useEffect(() => {
    providers.set(instanceKey, {
      types: new Set(typesKey.split(',')),
      provider: (target) => latest.current(target),
    });
    return () => {
      providers.delete(instanceKey);
    };
  }, [instanceKey, typesKey]);
}
