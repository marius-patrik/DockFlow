import { useCallback, useEffect, useState } from 'react';
import { loadRemoteServerRegistry } from '@/lib/remote-servers/load-remote-server-registry';
import type { RemoteServerRegistry } from '@/lib/remote-servers/remote-server-types';
import { saveRemoteServerRegistry } from '@/lib/remote-servers/save-remote-server-registry';
import { REGISTRY_CHANGED_EVENT } from './RemoteServerSwitcher';

export function useRemoteServerRegistry() {
  const [registry, setRegistry] = useState<RemoteServerRegistry>(() => loadRemoteServerRegistry());
  useEffect(() => {
    const reload = () => setRegistry(loadRemoteServerRegistry());
    window.addEventListener(REGISTRY_CHANGED_EVENT, reload);
    window.addEventListener('storage', reload);
    return () => {
      window.removeEventListener(REGISTRY_CHANGED_EVENT, reload);
      window.removeEventListener('storage', reload);
    };
  }, []);
  const commit = useCallback((next: RemoteServerRegistry) => {
    setRegistry(next);
    saveRemoteServerRegistry(next);
    window.dispatchEvent(new Event(REGISTRY_CHANGED_EVENT));
  }, []);
  return { registry, commit };
}
