export type BrowserSocketData =
  | { kind: 'browser-wisp'; userId: string; adBlock: boolean; allowLocalNetwork: boolean }
  | { kind: 'browser-ws'; userId: string; adBlock: boolean; allowLocalNetwork: boolean };
