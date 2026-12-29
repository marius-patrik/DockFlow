/**
 * Parse the accumulated `gh auth login --web` output for the
 * one-time device code and the device URL gh printed, plus whether
 * gh is waiting for Enter before polling (older gh attached to a
 * terminal). Pure: the caller feeds it the output tail on every
 * chunk and acts on the first code it sees.
 */
export interface DeviceFlowOutput {
  code: string | null;
  url: string | null;
  needsEnter: boolean;
}

export function parseDeviceFlowOutput(output: string): DeviceFlowOutput {
  const code = output.match(/one-time code:\s*([A-Z0-9]{4}-[A-Z0-9]{4})/i);
  const url = output.match(/https:\/\/\S+\/login\/device\S*/);
  return {
    code: code ? (code[1] as string).toUpperCase() : null,
    url: url ? url[0] : null,
    needsEnter: /press enter/i.test(output),
  };
}
