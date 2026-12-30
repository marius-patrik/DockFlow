export interface RegisteredBrowserFrame {
  tabId: string;
  iframe: HTMLIFrameElement;
  /** Panel-known current navigated URL (authoritative page identity). */
  url: string;
}

export const frames = new Map<string, { iframe: HTMLIFrameElement; getUrl: () => string }>();
