// biome-ignore-all lint/correctness/noInnerDeclarations: plain runtime script, var scoping is intentional
// biome-ignore-all lint/complexity/useOptionalChain: plain runtime script kept dependency-free and explicit
/*
 * Dockflow browser service worker. Scope: /scramjet/
 *   /scramjet/p/<encoded-url>   normal profile
 *   /scramjet/pv/<encoded-url>  private profile (separate cookie jar,
 *                               never persisted)
 * Everything else under /scramjet/ (this file, transport.js, inject.js)
 * is served statically and never intercepted.
 *
 * This is a minimal controller built on @mercuryworkshop/scramjet core
 * (ScramjetFetchHandler) because @mercuryworkshop/scramjet-controller is
 * not installed. The panel talks to it via postMessage:
 *   {type:'dockflow-browser:config', adBlock, allowLocalNetwork,
 *    pdfHandoff, blockedDomains}
 *   {type:'dockflow-browser:load-cookies', profile, dump}
 *   {type:'dockflow-browser:clear-cookies', profile}
 *   {type:'dockflow-browser:set-cookie', profile, cookies:[{url,cookie}]}
 *   {type:'dockflow-browser:cookie-sync-request', profile} (+ MessagePort)
 *   'keepalive' (string) — resets the SW idle timer; panel pings 15s.
 * It broadcasts {type:'dockflow-browser:cookies', profile, dump} whenever
 * the normal-profile jar changes so the panel can persist it.
 */
// URL.createObjectURL/revokeObjectURL are not exposed in
// ServiceWorkerGlobalScope (Window/DedicatedWorker only), but scramjet
// core binds them unconditionally at top level
// (globalThis.URL.createObjectURL.bind(...)), which threw during script
// evaluation and made registration fail with the opaque "ServiceWorker
// script evaluation failed". Stub them before importing scramjet: the
// SW never mints real blob URLs (page-side clients have the real API),
// so a unique blob: string is enough for code paths that only format one.
if (typeof URL.createObjectURL !== 'function') {
  URL.createObjectURL = () =>
    `blob:${self.location.origin}/${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
}
if (typeof URL.revokeObjectURL !== 'function') {
  URL.revokeObjectURL = () => {};
}

// Capture import failures instead of letting them abort evaluation:
// a failed importScripts otherwise surfaces only as the browser's
// generic "script evaluation failed", with no script URL or cause.
// Listeners below still register so the panel can query the real error
// via 'dockflow-browser:status-request' and proxied fetches can report it.
var loadError = null;
try {
  importScripts('/scramjet/transport.js');
} catch (error) {
  loadError = { script: '/scramjet/transport.js', error: error };
}
if (!loadError) {
  try {
    importScripts('/api/browser/assets/scramjet.js');
  } catch (error) {
    loadError = { script: '/api/browser/assets/scramjet.js', error: error };
  }
}
if (!loadError && !(self.$scramjet && self.__dockflowBrowserTransport)) {
  loadError = {
    script: '/api/browser/assets/scramjet.js',
    error: new Error('scramjet/transport globals missing after importScripts'),
  };
}

function loadErrorDetail() {
  if (!loadError) return null;
  var error = loadError.error;
  return {
    script: loadError.script,
    name: error?.name ? error.name : 'Error',
    message: error?.message ? error.message : String(error),
  };
}

var PREFIXES = { normal: '/scramjet/p/', private: '/scramjet/pv/' };
var config = {
  adBlock: true,
  allowLocalNetwork: false,
  pdfHandoff: true,
  blockedDomains: [],
};
var profiles = {}; // profile -> {context, handler, jar}
var wasmReady = null;

function ensureWasm() {
  if (!wasmReady) {
    wasmReady = fetch('/api/browser/assets/scramjet.wasm')
      .then((response) => {
        if (!response.ok) {
          throw new Error(`scramjet.wasm fetch failed: ${response.status} ${response.statusText}`);
        }
        return response.arrayBuffer();
      })
      .then((bytes) => {
        self.$scramjet.setWasm(new Uint8Array(bytes));
      })
      .catch((error) => {
        // Don't cache a rejected promise forever; next fetch retries.
        wasmReady = null;
        throw error;
      });
  }
  return wasmReady;
}

function isBlocked(hostname) {
  if (!config.adBlock) return false;
  var host = String(hostname || '').toLowerCase();
  return config.blockedDomains.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

function broadcast(message) {
  return self.clients.matchAll({ includeUncontrolled: true }).then((clients) => {
    clients.forEach((client) => {
      client.postMessage(message);
    });
  });
}

function injectScripts(profile, _meta, htmlcontext, script) {
  var init = {
    profile: profile,
    prefix: PREFIXES[profile],
    adBlock: config.adBlock,
    allowLocalNetwork: config.allowLocalNetwork,
    pdfHandoff: config.pdfHandoff,
    initHeaders: ((htmlcontext && htmlcontext.headers) || []).filter(
      (pair) => String(pair[0]).toLowerCase() !== 'set-cookie',
    ),
    history: (htmlcontext && htmlcontext.history) || [],
  };
  var jar = profiles[profile]?.jar;
  if (jar && profile === 'normal') {
    var dump = jar.dump();
    // Keep the URL sane; inject re-syncs cookies from the SW regardless.
    if (dump && dump.length < 4000) init.cookies = dump;
  }
  var encoded = btoa(unescape(encodeURIComponent(JSON.stringify(init))))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  var query = `?adblock=${config.adBlock ? '1' : '0'}&local=${config.allowLocalNetwork ? '1' : '0'}`;
  return [
    script(`/scramjet/transport.js${query}`),
    script('/api/browser/assets/scramjet.js'),
    script(`/scramjet/inject.js?init=${encoded}`),
  ];
}

function buildProfile(profile) {
  var existing = profiles[profile];
  var jar = existing ? existing.jar : new self.$scramjet.CookieJar();
  var transport = self.__dockflowBrowserTransport.createTransport({
    adBlock: config.adBlock,
    allowLocalNetwork: config.allowLocalNetwork,
  });
  var context = {
    config: JSON.parse(JSON.stringify(self.$scramjet.defaultConfig)),
    prefix: new URL(PREFIXES[profile], self.location.origin),
    cookieJar: jar,
    interface: {
      codecEncode: self.__dockflowBrowserTransport.codecEncode,
      codecDecode: self.__dockflowBrowserTransport.codecDecode,
      getInjectScripts: (meta, _handler, htmlcontext, script) =>
        injectScripts(profile, meta, htmlcontext, script),
      getWorkerInjectScripts: () => {
        var query =
          '?adblock=' +
          (config.adBlock ? '1' : '0') +
          '&local=' +
          (config.allowLocalNetwork ? '1' : '0');
        return (
          'importScripts("/scramjet/transport.js' +
          query +
          '","/api/browser/assets/scramjet.js","/scramjet/inject.js?worker=' +
          profile +
          '");'
        );
      },
    },
  };
  // Mask our runtime files from performance entries / stack traces.
  context.config.maskedfiles = (context.config.maskedfiles || []).concat([
    'transport.js',
    'inject.js',
    'scramjet.js',
  ]);
  var handler = new self.$scramjet.ScramjetFetchHandler({
    transport: transport,
    context: context,
    crossOriginIsolated: false,
    sendSetCookie: (_cookies) => {
      if (profile === 'normal') {
        return broadcast({
          type: 'dockflow-browser:cookies',
          profile: profile,
          dump: jar.dump(),
        });
      }
      return Promise.resolve();
    },
    fetchDataUrl: (dataUrl) => fetch(dataUrl),
    fetchBlobUrl: (blobUrl) => {
      // Blob URLs minted in the page are not reachable from the SW;
      // upstream controller relays these via the frame. Best effort only.
      return fetch(blobUrl).catch(
        () => new Response('Blob URL unavailable in service worker', { status: 404 }),
      );
    },
  });
  // Ad/tracker blocking at the intercept layer (before any network I/O).
  var plugin = new self.$scramjet.Plugin('dockflow-adblock');
  plugin.tap(handler.hooks.fetch.intercept, (hookContext, props) => {
    var hostname = hookContext.parsed?.url?.hostname;
    if (hostname && isBlocked(hostname)) {
      props.response = {
        body: '',
        headers: self.$scramjet.ScramjetHeaders.fromRawHeaders([
          ['content-type', 'text/plain; charset=utf-8'],
        ]),
        status: 403,
        statusText: 'Blocked by Dockflow ad/tracker blocklist',
      };
    }
  });
  profiles[profile] = { context: context, handler: handler, jar: jar };
  return profiles[profile];
}

function profileForPath(pathname) {
  if (pathname.indexOf(PREFIXES.private) === 0) return 'private';
  if (pathname.indexOf(PREFIXES.normal) === 0) return 'normal';
  return null;
}

function pdfHandoffPage(realUrl) {
  var escaped = JSON.stringify(realUrl);
  return (
    '<!doctype html><meta charset="utf-8"><title>PDF</title>' +
    '<body style="font-family:system-ui;padding:2rem">' +
    '<p>Opening PDF in Dockflow…</p>' +
    '<script>parent.postMessage({type:"dockflow-browser:pdf",url:' +
    escaped +
    '},"*");</script></body>'
  );
}

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('message', (event) => {
  var data = event.data;
  if (!data || typeof data !== 'object') return; // keepalive ping
  if (data.type === 'dockflow-browser:status-request') {
    if (event.ports?.[0]) {
      event.ports[0].postMessage({ ok: !loadError, loadError: loadErrorDetail() });
    }
    return;
  }
  if (loadError) {
    // Engine never loaded; report instead of throwing on missing globals.
    broadcast({
      type: 'dockflow-browser:engine-error',
      loadError: loadErrorDetail(),
    }).catch(() => {});
    return;
  }
  if (data.type === 'dockflow-browser:config') {
    config.adBlock = data.adBlock !== false;
    config.allowLocalNetwork = data.allowLocalNetwork === true;
    config.pdfHandoff = data.pdfHandoff !== false;
    if (Array.isArray(data.blockedDomains)) config.blockedDomains = data.blockedDomains;
    // Rebuild handlers so transports pick up the new config; jars survive.
    Object.keys(profiles).forEach(buildProfile);
  } else if (data.type === 'dockflow-browser:load-cookies') {
    var profile = buildProfile(data.profile === 'private' ? 'private' : 'normal');
    if (typeof data.dump === 'string' && data.dump) {
      try {
        profile.jar.load(data.dump);
      } catch (_e) {
        /* corrupt dump: start clean */
      }
    }
  } else if (data.type === 'dockflow-browser:clear-cookies') {
    var target = profiles[data.profile === 'private' ? 'private' : 'normal'];
    if (target) target.jar.clear();
    if (data.profile !== 'private') {
      broadcast({ type: 'dockflow-browser:cookies', profile: 'normal', dump: '' });
    }
  } else if (data.type === 'dockflow-browser:set-cookie') {
    var owner = buildProfile(data.profile === 'private' ? 'private' : 'normal');
    (data.cookies || []).forEach((entry) => {
      try {
        owner.jar.setCookies(entry.cookie, new URL(entry.url));
      } catch (_e) {
        /* malformed cookie from page */
      }
    });
    if (data.profile !== 'private') {
      broadcast({ type: 'dockflow-browser:cookies', profile: 'normal', dump: owner.jar.dump() });
    }
  } else if (data.type === 'dockflow-browser:cookie-sync-request') {
    var source = profiles[data.profile === 'private' ? 'private' : 'normal'];
    var dump = source ? source.jar.dump() : '';
    if (event.ports?.[0]) event.ports[0].postMessage({ dump: dump });
  }
});

self.addEventListener('fetch', (event) => {
  var url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  var profile = profileForPath(url.pathname);
  if (!profile) return;
  event.respondWith(
    (async () => {
      if (loadError) {
        var detail = loadErrorDetail();
        throw new Error(
          `Browser engine failed to load ${detail.script}: ${detail.name}: ${detail.message}`,
        );
      }
      await ensureWasm();
      var entry = profiles[profile] || buildProfile(profile);
      var request = event.request;
      var realUrl = self.__dockflowBrowserTransport.codecDecode(
        url.pathname.slice(PREFIXES[profile].length),
      );
      if (
        config.pdfHandoff &&
        (request.destination === 'document' ||
          request.destination === 'iframe' ||
          request.destination === '') &&
        /\.pdf$/i.test(new URL(realUrl).pathname)
      ) {
        return new Response(pdfHandoffPage(realUrl), {
          headers: { 'content-type': 'text/html; charset=utf-8' },
        });
      }
      var client = event.clientId ? await self.clients.get(event.clientId) : null;
      // Scramjet's fetch handler only creates a trackedClient (with the
      // history array its HTML rewriter dereferences unconditionally for
      // document/iframe fetches: parsed.trackedClient!.history) when
      // clientId is non-empty. The initial iframe navigation comes from
      // the Dockflow panel page, which is outside this SW's /scramjet/
      // scope and therefore uncontrolled: event.clientId is '' and only
      // event.resultingClientId (the frame being navigated) is set.
      // Passing '' crashed every first page load with "Cannot read
      // properties of undefined (reading 'history')". Prefer
      // resultingClientId for navigations — it becomes the loaded
      // page's clientId for its subresource requests, so history lands
      // in the bucket the page later reads — and fall back to a stable
      // per-profile bucket if neither id exists.
      var trackedClientId =
        event.resultingClientId || event.clientId || `dockflow-untracked-${profile}`;
      // A navigation mints a new client id; alias it to the initiating
      // frame's tracked client so history survives across navigations
      // instead of resetting to an empty bucket each load.
      if (event.clientId && event.resultingClientId && event.clientId !== event.resultingClientId) {
        try {
          var tracked = entry.handler.trackedClients;
          var previous = tracked.get(event.clientId);
          if (previous && !tracked.get(event.resultingClientId)) {
            tracked.set(event.resultingClientId, previous);
          }
        } catch (_e) {
          /* trackedClients shape changed upstream; history just resets */
        }
      }
      var body = null;
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        body = await request.clone().arrayBuffer();
      }
      var result = await entry.handler.handleFetch({
        rawUrl: url,
        rawReferrer: request.referrer || null,
        rawDestination: request.destination,
        mode: request.mode,
        referrer: request.referrer || '',
        method: request.method,
        body: body,
        cache: request.cache,
        initialHeaders: self.$scramjet.ScramjetHeaders.fromNativeHeaders(request.headers),
        rawClientUrl: client ? new URL(client.url) : undefined,
        clientId: trackedClientId,
      });
      var nullBody = result.status === 204 || result.status === 205 || result.status === 304;
      return new Response(nullBody ? null : result.body, {
        status: result.status,
        statusText: result.statusText,
        headers: result.headers.toNativeHeaders(),
      });
    })().catch((error) => {
      var message = error?.message ? error.message : String(error);
      return new Response(
        '<!doctype html><meta charset="utf-8"><title>Browser error</title>' +
          '<body style="font-family:system-ui;padding:2rem">' +
          '<h1>Could not load page</h1><p>' +
          message.replace(/</g, '&lt;') +
          '</p><p><a href="">Retry</a></p>' +
          '<script>parent.postMessage({type:"dockflow-browser:error",message:' +
          JSON.stringify(message) +
          '},"*");</script></body>',
        { status: 502, headers: { 'content-type': 'text/html; charset=utf-8' } },
      );
    }),
  );
});
