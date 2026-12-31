import type {
  SlideApi,
  SlideHost,
  SlideMutationProcedure,
  SlideQueryProcedure,
} from './slide-host-types';

/** Unregistered query: pending forever is wrong, so it errors typed. */
function unregisteredQuery<Input, Output>(): SlideQueryProcedure<Input, Output> {
  return {
    queryOptions: () => ({
      queryKey: ['slide-host-unregistered'],
      queryFn: async (): Promise<Output> => {
        throw new Error('Slide host is not registered');
      },
    }),
    queryKey: () => ['slide-host-unregistered'],
  } as SlideQueryProcedure<Input, Output>;
}

function unregisteredMutation<Input, Output>(): SlideMutationProcedure<Input, Output> {
  return {
    mutationOptions: (options) => ({
      ...options,
      mutationFn: async (): Promise<Output> => {
        throw new Error('Slide host is not registered');
      },
    }),
  } as SlideMutationProcedure<Input, Output>;
}

const unregisteredApi: SlideApi = {
  presentations: {
    list: unregisteredQuery(),
    get: unregisteredQuery(),
    onlinePictures: unregisteredQuery(),
    create: unregisteredMutation(),
    update: unregisteredMutation(),
    delete: unregisteredMutation(),
    duplicate: unregisteredMutation(),
    exportPptx: unregisteredMutation(),
    importPptx: unregisteredMutation(),
    clean: unregisteredMutation(),
    setPinned: unregisteredMutation(),
    clearRecent: unregisteredMutation(),
    saveAs: unregisteredMutation(),
    importTheme: unregisteredMutation(),
  },
};

/** Mutable registry behind register/get (one module, so every plugin
 * consumer shares the single registered host). */
export const slideHostState: { host: SlideHost } = {
  host: {
    useSession: () => ({ data: null, isPending: false }),
    useSlideApi: () => unregisteredApi,
  },
};
