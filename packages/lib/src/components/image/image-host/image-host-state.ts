import type { ImageHost } from '@dockflow/lib/components/image/image-host/image-host-types';

const unregistered = (): never => {
  throw new Error('Image host not registered: server image API unavailable');
};

/** Mutable registry behind register/get (one module, so every plugin
 * consumer shares the single registered host). */
export const imageHostState: { host: ImageHost } = {
  host: {
    useSession: () => ({ data: null }),
    useTrpc: unregistered,
    useClient: unregistered,
    language: () => 'en',
  },
};
