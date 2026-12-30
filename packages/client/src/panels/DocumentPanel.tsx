import { lazy } from 'react';

export type SourceMode = 'typst' | 'latex' | 'markdown';

export type SaveStatus = 'idle' | 'unsaved' | 'saving' | 'saved' | 'error';

// Code mode (Monaco) loads on first switch, keeping rich Document fast.
export const UntitledCodeEditor = lazy(() =>
  import('./EditorPanel').then((module) => ({ default: module.UntitledCodeEditor })),
);

export { documentPathFromPanelId } from '@/lib/document';
