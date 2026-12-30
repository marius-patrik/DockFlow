interface AutofillField {
  selector?: string;
  autocomplete?: string;
  name?: string | undefined;
  type?: string | undefined;
  value: string;
}

/** Bridge command payload; `fields` carries the autofill command's values. */
export type BrowserCommandPayload = Record<string, unknown> & { fields?: AutofillField[] };

export interface BrowserPageField {
  type: string;
  name: string;
  id: string;
  autocomplete: string;
  placeholder: string;
}

export type BrowserPageEvent =
  | { event: 'ready'; url: string; title: string; profile: string }
  | { event: 'navigate'; url: string; title: string }
  | { event: 'load'; url: string; title: string }
  | { event: 'popup'; url: string; target?: string }
  | { event: 'pdf'; url: string }
  | { event: 'download'; url: string; filename?: string }
  | { event: 'error'; message: string }
  | { event: 'extension'; present: boolean; version: string | null }
  | { event: 'autofill-opportunity'; url: string; origin: string; fields: BrowserPageField[] }
  | {
      event: 'context-menu';
      x: number;
      y: number;
      selection: string;
      editable: boolean;
      readOnly: boolean;
      sensitive: boolean;
      linkUrl: string;
      imageUrl: string;
      url: string;
    }
  | { event: 'keybinding'; binding: string; typing: boolean }
  | {
      event: 'credentials-request';
      id: string;
      operation: 'get' | 'create' | 'store';
      url: string;
      origin: string;
      options: Record<string, unknown>;
    };

export const pendingCommands = new Map<
  string,
  {
    resolve: (result: unknown) => void;
    timer: ReturnType<typeof setTimeout>;
    source: Window | null;
  }
>();
