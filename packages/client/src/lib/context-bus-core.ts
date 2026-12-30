export type ContextKind =
  | 'selection'
  | 'file'
  | 'diff'
  | 'terminal'
  | 'db-result'
  | 'db-schema'
  | 'page'
  | 'issue'
  | 'pull-request'
  | 'image'
  | 'text';

export interface ContextItem {
  id: string;
  kind: ContextKind;
  label: string;
  source: { panelId: string; targetType: string };
  ref?:
    | {
        path?: string | undefined;
        range?: { startLine: number; endLine: number } | undefined;
        url?: string | undefined;
        repo?: { owner: string; name: string } | undefined;
        number?: number | undefined;
        commit?: string | undefined;
      }
    | undefined;
  body: string;
  language?: string | undefined;
  truncated?: { originalBytes: number; keptBytes: number } | undefined;
  capturedAt: string;
}

export const CONTEXT_ITEM_CAP_BYTES = 64 * 1024;

export const CONTEXT_SEND_CAP_BYTES = 256 * 1024;

export const encoder = new TextEncoder();
