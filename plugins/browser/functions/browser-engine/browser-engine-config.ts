export interface BrowserEngineConfig {
  adBlock: boolean;
  allowLocalNetwork: boolean;
  pdfHandoff: boolean;
}

export const DEFAULT_BROWSER_CONFIG: BrowserEngineConfig = {
  adBlock: true,
  allowLocalNetwork: false,
  pdfHandoff: true,
};
