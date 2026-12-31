import { submitBridges } from './omnibar';

/** Forward an omnibar submit to the panel's bridged handler, if any. */
export function runOmnibarSubmitBridge(panelId: string, value: string): boolean {
  const handler = submitBridges.get(panelId);
  if (!handler) return false;
  handler(value);
  return true;
}
