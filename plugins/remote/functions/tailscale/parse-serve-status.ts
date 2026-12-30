import type { TailscaleServeMapping } from '../tailscale-types';

type Json = Record<string, unknown>;

function obj(value: unknown): Json {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : {};
}
function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/**
 * Parse `tailscale serve status --json` into flags + mapping detail.
 * Shape (ipn.ServeConfig): TCP{port:{HTTPS}}, Web{host:port:{Handlers
 * {path:{Proxy}}}}, AllowFunnel{host:port:bool}.
 */
export function parseServeStatus(raw: unknown): {
  serve: boolean;
  funnel: boolean;
  mappings: TailscaleServeMapping[];
} {
  const s = obj(raw);
  const tcp = obj(s.TCP);
  const web = obj(s.Web);
  const allowFunnel = obj(s.AllowFunnel);
  const funnel = Object.values(allowFunnel).some((v) => v === true);
  const mappings: TailscaleServeMapping[] = [];
  for (const [hostPort, webRaw] of Object.entries(web)) {
    const portText = hostPort.split(':').pop() ?? '';
    const httpsPort = /^\d+$/.test(portText) ? Number(portText) : null;
    const handlers = obj(obj(webRaw).Handlers);
    const entries = Object.entries(handlers);
    if (entries.length === 0) {
      mappings.push({
        hostPort,
        httpsPort,
        path: '/',
        target: '',
        funnel: allowFunnel[hostPort] === true,
      });
    }
    for (const [path, handlerRaw] of entries) {
      const handler = obj(handlerRaw);
      mappings.push({
        hostPort,
        httpsPort,
        path,
        target: str(handler.Proxy) || str(handler.Path) || str(handler.Text),
        funnel: allowFunnel[hostPort] === true,
      });
    }
  }
  mappings.sort((a, b) => (a.httpsPort ?? 0) - (b.httpsPort ?? 0) || a.path.localeCompare(b.path));
  return {
    serve: Object.keys(tcp).length > 0 || Object.keys(web).length > 0,
    funnel,
    mappings,
  };
}
