import type { VectorHost } from './vector-host-types';

const unregistered = (): never => {
  throw new Error('Vector host not registered: server illustrator API unavailable');
};

/** Mutable registry behind register/get (one module, so every plugin
 * consumer shares the single registered host). */
export const vectorHostState: { host: VectorHost } = {
  host: {
    useTrpc: unregistered,
    useClient: unregistered,
    translate: (key: string) => key,
  },
};
