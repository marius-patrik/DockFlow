export function spaceMouseStatus(webHidAvailable: boolean): {
  supported: boolean;
  status: string;
  axes: string[];
} {
  return {
    supported: false,
    status: webHidAvailable
      ? 'WebHID present; 3Dconnexion driver support is not bundled — no device input is read today.'
      : 'No WebHID in this client; 3Dconnexion support needs the driver dependency decision — orbit/pan/zoom cover navigation today.',
    axes: ['tx', 'ty', 'tz', 'rx', 'ry', 'rz'],
  };
}
