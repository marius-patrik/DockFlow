import type { UseMutationOptions, UseQueryOptions } from '@tanstack/react-query';
import type { SlideDeck, SlideTheme } from '../../functions/slide-model';

/** Signed-in user the Slide panel gate needs. */
export interface SlideSession {
  user: { id: string; name?: string | null; email?: string | null };
}

/**
 * One server query procedure the panel calls through React Query:
 * the client registers the real tRPC procedure, whose queryOptions /
 * queryKey keep the cache keys identical to the shell's. Input is
 * the procedure's own options object; output shapes are declared
 * below for the fields the panel reads, and the client glue asserts
 * every declared procedure name against the real router, so drift
 * fails typecheck at registration, never at runtime.
 */
export interface SlideQueryProcedure<Input, Output> {
  queryOptions: (
    input?: Input | undefined,
    options?: Partial<UseQueryOptions<Output, Error, Output, readonly unknown[]>>,
  ) => UseQueryOptions<Output, Error, Output, readonly unknown[]> & {
    queryKey: readonly unknown[];
  };
  queryKey: (input?: Partial<Input>) => readonly unknown[];
}

/** One server mutation procedure, same registration contract as queries. */
export interface SlideMutationProcedure<Input, Output> {
  mutationOptions: (
    options?: UseMutationOptions<Output, Error, Input | void>,
  ) => UseMutationOptions<Output, Error, Input | void>;
}

/**
 * Procedure input: the server procedure's own options object, named
 * per procedure in the router; the client glue asserts each
 * procedure exists.
 */
export type SlideInput = Record<string, unknown>;

/** presentations.list entry; the panel lists recent decks by id. */
export interface SlidePresentationListItem {
  id: number;
  name: string;
  createdAt: string;
  updatedAt: string;
  pinned: boolean;
  final: boolean;
  slideCount: number;
  sizeBytes: number;
}

/** presentations.get / create / update / duplicate / setPinned answer. */
export interface SlidePresentationAnswer {
  id: number;
  name: string;
  deck: SlideDeck;
  createdAt: string;
  updatedAt: string;
}

/** presentations.delete answer. */
export interface SlideDeleteAnswer {
  deleted: boolean;
  trashed: boolean;
}

/** presentations.exportPptx answer: PPTX bytes, base64. */
export interface SlideExportPptxAnswer {
  filename: string;
  dataBase64: string;
  bytes: number;
}

/** presentations.importPptx answer: parsed deck plus saved row. */
export interface SlideImportPptxAnswer {
  deck: SlideDeck;
  presentation: SlidePresentationAnswer | null;
}

/** presentations.clean answer: cleaned deck plus findings. */
export interface SlideCleanAnswer {
  deck: SlideDeck;
  findings: unknown;
}

/** presentations.clearRecent answer. */
export interface SlideClearRecentAnswer {
  removed: number;
  keptPinned: number;
}

/** presentations.saveAs answer: file bytes or the saved row. */
export interface SlideSaveAsAnswer {
  format: string;
  filename: string;
  dataBase64: string | null;
  bytes: number;
  presentation: SlidePresentationAnswer | null;
}

/** presentations.onlinePictures result entry. */
export interface SlideOnlinePicture {
  id: string;
  title: string;
  creator: string;
  licence: string;
  thumbnail: string;
  width: number;
  height: number;
}

/** presentations.onlinePictures answer. */
export interface SlideOnlinePicturesAnswer {
  provider: string;
  status: string;
  results: SlideOnlinePicture[];
}

/** presentations.importTheme answer: the imported theme. */
export interface SlideImportThemeAnswer {
  theme: SlideTheme;
}

/** Declared presentations outputs, asserted against the real
 * router at registration (client store/register-slide-host). */
export interface SlideOutputs {
  list: SlidePresentationListItem[];
  get: SlidePresentationAnswer;
  onlinePictures: SlideOnlinePicturesAnswer;
  create: SlidePresentationAnswer;
  update: SlidePresentationAnswer;
  delete: SlideDeleteAnswer;
  duplicate: SlidePresentationAnswer;
  exportPptx: SlideExportPptxAnswer;
  importPptx: SlideImportPptxAnswer;
  clean: SlideCleanAnswer;
  setPinned: SlidePresentationAnswer;
  clearRecent: SlideClearRecentAnswer;
  saveAs: SlideSaveAsAnswer;
  importTheme: SlideImportThemeAnswer;
}

/**
 * The typed presentations tRPC surface the panel calls through
 * React Query (3 queries, 11 mutations): list/get/onlinePictures;
 * create/update/delete/duplicate/exportPptx/importPptx/clean/
 * setPinned/clearRecent/saveAs/importTheme.
 */
export interface SlideApi {
  presentations: {
    list: SlideQueryProcedure<SlideInput, SlideOutputs['list']>;
    get: SlideQueryProcedure<SlideInput, SlideOutputs['get']>;
    onlinePictures: SlideQueryProcedure<SlideInput, SlideOutputs['onlinePictures']>;
    create: SlideMutationProcedure<SlideInput, SlideOutputs['create']>;
    update: SlideMutationProcedure<SlideInput, SlideOutputs['update']>;
    delete: SlideMutationProcedure<SlideInput, SlideOutputs['delete']>;
    duplicate: SlideMutationProcedure<SlideInput, SlideOutputs['duplicate']>;
    exportPptx: SlideMutationProcedure<SlideInput, SlideOutputs['exportPptx']>;
    importPptx: SlideMutationProcedure<SlideInput, SlideOutputs['importPptx']>;
    clean: SlideMutationProcedure<SlideInput, SlideOutputs['clean']>;
    setPinned: SlideMutationProcedure<SlideInput, SlideOutputs['setPinned']>;
    clearRecent: SlideMutationProcedure<SlideInput, SlideOutputs['clearRecent']>;
    saveAs: SlideMutationProcedure<SlideInput, SlideOutputs['saveAs']>;
    importTheme: SlideMutationProcedure<SlideInput, SlideOutputs['importTheme']>;
  };
}

/**
 * The shell's half of the Slide panel, registered before the panel
 * loads (client store/register-slide-host): session and the typed
 * presentations tRPC surface above. Shell components (AnimatedIcon,
 * ColorPicker, FormErrorSummary, NumericInput, PanelSidebar,
 * PanelStates, Tip, ui button/input/toast) and shell functions
 * (account mirror, caught-error, confirm, date-time account locale,
 * form errors, omnibar, omit-undefined, paragraph align, toolbar,
 * toolbar focus, with-content-keys) live in @dockflow/lib and are
 * imported directly. Every member has a signed-out / local-only
 * default, so the panel degrades before/without registration (core
 * boots with the plugin absent); unregistered procedures error
 * typed.
 */
export interface SlideHost {
  useSession: () => { data: SlideSession | null | undefined; isPending: boolean };
  useSlideApi: () => SlideApi;
}
