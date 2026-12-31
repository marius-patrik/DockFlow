export interface InitScriptPage {
  addInitScript: (
    fn: (entries: [string, string][]) => void,
    entries: [string, string][],
  ) => Promise<unknown>;
}
