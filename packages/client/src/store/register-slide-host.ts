import { registerSlideHost } from '@dockflow/plugin-slide/components/slide-host/register-slide-host';
import type {
  SlideApi,
  SlideMutationProcedure,
  SlideOutputs,
  SlideQueryProcedure,
} from '@dockflow/plugin-slide/components/slide-host/slide-host-types';
import { useMemo } from 'react';
import { useSession } from '@/lib/auth-client';
import { type RouterOutputs, useTRPC } from '@/lib/trpc';
import './register-shell-host';

/**
 * Register the client shell as the slide plugin's host (session and
 * the typed presentations tRPC surface): the Slide panel lives in
 * @dockflow/plugin-slide and imports @dockflow/lib directly, never
 * the client or another plugin. Imported by the panel registry
 * before the plugin module, so registration happens before it
 * renders.
 *
 * The adapters below hand the plugin the real tRPC procedures, so
 * queryOptions/mutationOptions/queryKey keep the shell's cache
 * keys. The compile-time check asserts every declared procedure
 * name against the real router's presentations namespace, so
 * router drift fails typecheck here instead of at runtime. Answers
 * are the router's own shapes; the plugin declares the fields it
 * reads, so the adapters cast each procedure once.
 */
type DeclaredPresentations = keyof SlideOutputs;
type RouterPresentations = keyof RouterOutputs['presentations'];

// Every declared procedure exists on the router.
type NamesCheck = DeclaredPresentations extends RouterPresentations ? true : never;
const procedureChecks: [NamesCheck] = [true];

// Referenced so the checks above are never tree-shaken out of typecheck.
void procedureChecks;

function query<I, O>(procedure: unknown): SlideQueryProcedure<I, O> {
  return procedure as SlideQueryProcedure<I, O>;
}

function mutation<I, O>(procedure: unknown): SlideMutationProcedure<I, O> {
  return procedure as SlideMutationProcedure<I, O>;
}

registerSlideHost({
  useSession: () => {
    const { data, isPending } = useSession();
    return { data: data ?? null, isPending };
  },
  useSlideApi: () => {
    const trpc = useTRPC();
    return useMemo<SlideApi>(
      () => ({
        presentations: {
          list: query(trpc.presentations.list),
          get: query(trpc.presentations.get),
          onlinePictures: query(trpc.presentations.onlinePictures),
          create: mutation(trpc.presentations.create),
          update: mutation(trpc.presentations.update),
          delete: mutation(trpc.presentations.delete),
          duplicate: mutation(trpc.presentations.duplicate),
          exportPptx: mutation(trpc.presentations.exportPptx),
          importPptx: mutation(trpc.presentations.importPptx),
          clean: mutation(trpc.presentations.clean),
          setPinned: mutation(trpc.presentations.setPinned),
          clearRecent: mutation(trpc.presentations.clearRecent),
          saveAs: mutation(trpc.presentations.saveAs),
          importTheme: mutation(trpc.presentations.importTheme),
        },
      }),
      [trpc],
    );
  },
});
