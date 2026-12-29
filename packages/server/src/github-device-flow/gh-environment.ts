/**
 * Environment for spawned `gh` device-flow processes: per-user
 * config dir isolation, no browser launch on the server, plain
 * output for parsing, the host egress proxy when the service env
 * has none, and — critically — no server-env GitHub token/host
 * leaking into a per-user sign-in.
 */
export function ghEnvironment(input: {
  configDir: string;
  env: Record<string, string | undefined>;
  proxy: string | null;
}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    ...input.env,
    GH_CONFIG_DIR: input.configDir,
    // The user opens the device URL themselves; never launch a browser
    // (or fail trying) on the server.
    BROWSER: '/bin/true',
    NO_COLOR: '1',
    TERM: 'dumb',
    GH_NO_UPDATE_NOTIFIER: '1',
    GH_PROMPT_DISABLED: '1',
  };
  if (input.proxy && !env.HTTPS_PROXY && !env.https_proxy) {
    env.HTTPS_PROXY = input.proxy;
    env.HTTP_PROXY = input.proxy;
    env.NO_PROXY = env.NO_PROXY || '127.0.0.1,localhost,::1';
  }
  // A token/host in the server env must not leak into per-user auth.
  delete env.GH_TOKEN;
  delete env.GITHUB_TOKEN;
  delete env.GH_ENTERPRISE_TOKEN;
  delete env.GITHUB_ENTERPRISE_TOKEN;
  delete env.GH_HOST;
  return env;
}
