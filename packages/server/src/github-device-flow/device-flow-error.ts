import { githubDeviceUrl } from '@dockflow/plugin-forge/functions/github-enterprise';

/**
 * Last meaningful `gh` output line as the user-facing flow error,
 * with the one-time code scrubbed out. Network/TLS failures (the
 * usual cause: server egress proxy missing from the service env)
 * get an actionable prefix, raw detail kept.
 */
export function deviceFlowError(output: string, hostname: string): string {
  const lines = output
    .split(/\r?\n/)
    .map((line) => line.replace(/^!\s*/, '').trim())
    .filter(
      (line) =>
        line &&
        !/one-time code/i.test(line) &&
        !line.includes(githubDeviceUrl(hostname)) &&
        !/clipboard/i.test(line) &&
        !/press enter/i.test(line),
    );
  const last = (lines.at(-1) ?? 'GitHub CLI login failed').replace(
    /[A-Z0-9]{4}-[A-Z0-9]{4}/gi,
    '••••-••••',
  );
  if (/tls|handshake|dial tcp|connection refused|no such host|i\/o timeout|proxy/i.test(last)) {
    return `GitHub CLI could not reach ${hostname} from the server (network/TLS error — check the egress proxy in the API service env). Detail: ${last}`.slice(
      0,
      400,
    );
  }
  return last.slice(0, 300);
}
