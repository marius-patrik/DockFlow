/**
 * Document loading effect, extracted from DocumentPanel (god-file
 * ratchet split, TODO row 28); behaviour unchanged. Loads mirror +
 * account state, seeds untitled templates / default design, fetches
 * path/file/url content and converts it into the initial mode.
 */

import { normalizePageSetup } from '@dockflow/plugin-document/functions/page-setup';
import { bytesToBase64 } from '@dockflow/plugin-document/functions/pdf';
import { sourceFallbackMode } from '@dockflow/plugin-document/functions/source-fallback-mode';
import { normalizeStyleSets } from '@dockflow/plugin-document/functions/style-sets/normalize-style-sets';
import type { DocumentStyleSet } from '@dockflow/plugin-document/functions/style-sets/style-set-types';
import {
  type DocumentStyle,
  normalizeCustomStyles,
} from '@dockflow/plugin-document/functions/styles';
import { DOCUMENT_TEMPLATES } from '@dockflow/plugin-document/functions/templates';
import { useEffect, useEffectEvent } from 'react';
import { loadDefaultDesign } from '@/components/document/DocumentDesignBar';
import { reportCaughtError } from '@/lib/caught-error/report-caught-error';
import {
  DEFAULT_DOCUMENT_PAGE_SETUP,
  type DocumentComment,
  type DocumentMode,
  type DocumentPageSetup,
  type DocumentSource,
  type DocumentStateData,
  documentExtension,
  documentFileKey,
  modeForPath,
  type PandocFormat,
  type PandocInputFormat,
  pandocFormatForExtension,
} from '@/lib/document';
import { loadDocumentMirror } from '@/lib/document-mirror';
import type { useTRPCClient } from '@/lib/trpc';
import type { SaveStatus, SourceMode } from './DocumentPanel';

type Dispatch<T> = import('react').Dispatch<import('react').SetStateAction<T>>;

interface UseDocumentLoadingOptions {
  source: DocumentSource;
  loadRetry: number;
  title: string;
  defaultModeSetting: unknown;
  client: ReturnType<typeof useTRPCClient>;
  pandoc: (
    from: PandocInputFormat,
    to: PandocFormat,
    input: string,
    inputBase64?: boolean,
    standalone?: boolean,
  ) => Promise<{ text?: string | null; dataBase64?: string | null }>;
  seedEditor: (seed: unknown) => void;
  loadedRef: import('react').RefObject<boolean>;
  serverBaseRef: import('react').RefObject<string | undefined>;
  setLoading: Dispatch<boolean>;
  setLoadError: Dispatch<Error | null>;
  setFileKey: Dispatch<string | null>;
  setMode: Dispatch<DocumentMode>;
  setSources: Dispatch<Record<SourceMode, string>>;
  setPageSetup: Dispatch<DocumentPageSetup>;
  setComments: Dispatch<DocumentComment[]>;
  setCustomStyles: Dispatch<DocumentStyle[]>;
  setSavedStyleSets: Dispatch<DocumentStyleSet[]>;
  setActiveStyleSetId: Dispatch<string | null>;
  setTools: Dispatch<{ pandoc: string | null; typst: string | null } | null>;
  setSaveStatus: Dispatch<SaveStatus>;
}

export function useDocumentLoading({
  source,
  loadRetry,
  title,
  defaultModeSetting,
  client,
  pandoc,
  seedEditor,
  loadedRef,
  serverBaseRef,
  setLoading,
  setLoadError,
  setFileKey,
  setMode,
  setSources,
  setPageSetup,
  setComments,
  setCustomStyles,
  setSavedStyleSets,
  setActiveStyleSetId,
  setTools,
  setSaveStatus,
}: UseDocumentLoadingOptions) {
  const ext = documentExtension(title);
  // An Effect Event: load once per source (or explicit retry); the
  // setters/client/title read at load time are the latest without
  // their identity re-triggering a load that would clobber edits.
  const loadDocument = useEffectEvent(() => {
    let cancelled = false;
    loadedRef.current = false;
    setLoading(true);
    setLoadError(null);
    void (async () => {
      try {
        const key = await documentFileKey(source);
        if (cancelled) return;
        setFileKey(key);
        // Restore settings/comments (and untitled content) from mirror +
        // account state; workspace file content wins for path sources.
        const mirror = loadDocumentMirror(key);
        let saved: DocumentStateData | null = mirror;
        try {
          const remote = await client.document.state.get.query({ fileKey: key });
          if (remote) serverBaseRef.current = remote.updatedAt;
          if (remote && (!saved || remote.updatedAt > saved.updatedAt)) saved = remote;
        } catch {
          // Router/DB not wired yet: mirror only.
        }
        if (cancelled) return;
        if (saved) {
          // The mirror holds the full page setup (paper sizes and
          // per-side margins the account contract does not carry yet).
          setPageSetup(normalizePageSetup(mirror?.pageSetup ?? saved.pageSetup));
          setComments(saved.comments ?? []);
          setCustomStyles(normalizeCustomStyles(saved.styles));
          setSavedStyleSets(normalizeStyleSets(saved.styleSets));
          setActiveStyleSetId(saved.activeStyleSetId ?? null);
        } else if (source.kind === 'untitled') {
          // Design > Set as default: new documents seed from the
          // stored template design (.agents/notes/requirements/document-design.md).
          const defaultDesign = loadDefaultDesign();
          if (defaultDesign) {
            setPageSetup({
              ...DEFAULT_DOCUMENT_PAGE_SETUP,
              design: defaultDesign,
              fontFamily: defaultDesign.defaults.fontFamily,
              fontSizePt: defaultDesign.defaults.fontSizePt,
            });
          }
        }
        void client.document.tools
          .query()
          .then((result) => {
            if (!cancelled) setTools(result);
          })
          .catch((error) => {
            reportCaughtError('load document tools', error);
            return undefined;
          });

        const applySavedContent = (): boolean => {
          if (!saved) return false;
          setMode(saved.mode);
          if (saved.doc) seedEditor(saved.doc);
          if (saved.source !== null && saved.mode !== 'wysiwyg' && saved.mode !== 'pdf') {
            setSources((previous) => ({
              ...previous,
              [saved.mode as SourceMode]: saved.source ?? '',
            }));
          }
          return true;
        };

        if (source.kind === 'untitled') {
          if (!applySavedContent()) {
            const template = DOCUMENT_TEMPLATES[source.template ?? 'blank'];
            seedEditor(structuredClone(template.doc));
            setMode('wysiwyg');
            // Design > Set as default: new documents seed from the
            // stored template design (.agents/notes/requirements/document-design.md).
            const defaultDesign = loadDefaultDesign();
            if (defaultDesign) {
              setPageSetup({
                ...DEFAULT_DOCUMENT_PAGE_SETUP,
                design: defaultDesign,
                fontFamily: defaultDesign.defaults.fontFamily,
                fontSizePt: defaultDesign.defaults.fontSizePt,
              });
            }
          }
        } else if (source.kind === 'url' && modeForPath(title) === 'pdf') {
          setMode('pdf');
        } else if (source.kind === 'path' && ext === 'pdf') {
          setMode('pdf');
        } else {
          // Text/binary document: fetch bytes/text.
          let text: string | null = null;
          let dataBase64: string | null = null;
          if (source.kind === 'path') {
            const result = await client.document.readFile.query({ path: source.path });
            text = result.text;
            dataBase64 = result.dataBase64;
          } else if (source.kind === 'file') {
            const bytes = new Uint8Array(source.data);
            if (ext === 'docx' || ext === 'odt') dataBase64 = bytesToBase64(bytes);
            else text = new TextDecoder().decode(bytes);
          } else if (source.kind === 'url') {
            const response = await fetch(source.url);
            if (!response.ok) throw new Error(`Remote server returned ${response.status}`);
            text = await response.text();
          }
          if (cancelled) return;
          const format = pandocFormatForExtension(ext);
          const initialMode =
            defaultModeSetting === 'wysiwyg' && ext !== 'pdf' ? 'wysiwyg' : modeForPath(title);
          if (ext === 'docx' || ext === 'odt' || ext === 'html' || ext === 'htm') {
            const result = await pandoc(
              format ?? 'html',
              'html',
              dataBase64 ?? text ?? '',
              dataBase64 !== null,
            );
            if (cancelled) return;
            seedEditor(result.text ?? '');
            setMode('wysiwyg');
          } else if (initialMode === 'wysiwyg' && format) {
            try {
              const result = await pandoc(format, 'html', text ?? '');
              if (cancelled) return;
              seedEditor(result.text ?? '');
              if (format === 'typst' || format === 'latex' || format === 'markdown') {
                setSources((previous) => ({ ...previous, [format]: text ?? '' }));
              }
              setMode('wysiwyg');
            } catch (conversionError) {
              // Pandoc unavailable on the host must not stop a text
              // document opening: fall back to editable source.
              const fallback = sourceFallbackMode(ext);
              if (!fallback) throw conversionError;
              if (cancelled) return;
              setSources((previous) => ({ ...previous, [fallback]: text ?? '' }));
              setMode(fallback);
            }
          } else {
            const sourceMode: SourceMode =
              ext === 'typ' ? 'typst' : ext === 'tex' ? 'latex' : 'markdown';
            setSources((previous) => ({ ...previous, [sourceMode]: text ?? '' }));
            setMode(sourceMode);
            // Also seed the editor lazily on first switch; doc stays empty.
          }
        }
        if (!cancelled) {
          loadedRef.current = true;
          setLoading(false);
          setSaveStatus('saved');
        }
      } catch (error) {
        if (!cancelled) {
          setLoadError(error instanceof Error ? error : new Error(String(error)));
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  });
  useEffect(() => {
    void [source, loadRetry]; // trigger only: the event reads latest values
    return loadDocument();
  }, [source, loadRetry]);
}
