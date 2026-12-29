// biome-ignore-all lint/correctness/noInnerDeclarations: plain runtime script, var scoping is intentional
// biome-ignore-all lint/complexity/useOptionalChain: plain runtime script kept dependency-free and explicit
/*
 * Dockflow browser transport (plain JS, loaded in the service worker,
 * in proxied documents via the inject script, and in proxied workers).
 *
 * Implements the @mercuryworkshop/proxy-transports ProxyTransport
 * interface ({init, ready, request, connect}) that scramjet 2.1 core
 * expects, backed by Dockflow's own server:
 *   request -> POST /api/browser/fetch   (server fetches upstream)
 *   connect -> WS   /api/browser/ws      (server relays upstream WS)
 *
 * This exists because the TLS-capable wisp transports
 * (@mercuryworkshop/libcurl-transport / epoxy-transport) and the
 * scramjet controller are not installed; the auth-gated wisp endpoint
 * (/api/browser/wisp/) is live server-side for when they are.
 * Config arrives via this script's query string (?adblock=0&local=1)
 * or an explicit options object.
 */
(() => {
  var scriptConfig = {};
  try {
    var src = document.currentScript?.src || '';
    var params = new URL(src, location.href).searchParams;
    if (params.has('adblock')) scriptConfig.adBlock = params.get('adblock') !== '0';
    if (params.has('local')) scriptConfig.allowLocalNetwork = params.get('local') === '1';
  } catch (_e) {
    /* service worker / worker context: no document */
  }

  function base64FromBuffer(buffer) {
    var bytes = new Uint8Array(buffer);
    var binary = '';
    var chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  function bufferFromBase64(base64) {
    var binary = atob(base64);
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
  }

  async function bodyToBase64(body) {
    if (body == null) return null;
    if (typeof body === 'string') {
      return base64FromBuffer(new TextEncoder().encode(body).buffer);
    }
    if (body instanceof ArrayBuffer) return base64FromBuffer(body);
    if (ArrayBuffer.isView(body)) {
      return base64FromBuffer(
        body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength),
      );
    }
    if (typeof Blob !== 'undefined' && body instanceof Blob) {
      return base64FromBuffer(await body.arrayBuffer());
    }
    if (typeof FormData !== 'undefined' && body instanceof FormData) {
      // Multipart bodies are re-encoded by the server fetch; boundary is
      // regenerated there from the content-type we forward. Best effort:
      // send as urlencoded when all values are strings.
      var params = new URLSearchParams();
      body.forEach((value, key) => {
        params.append(key, typeof value === 'string' ? value : value.name || '');
      });
      return base64FromBuffer(new TextEncoder().encode(params.toString()).buffer);
    }
    if (body && typeof body.getReader === 'function') {
      var buffer = await new Response(body).arrayBuffer();
      return base64FromBuffer(buffer);
    }
    return base64FromBuffer(new TextEncoder().encode(String(body)).buffer);
  }

  function createTransport(options) {
    var config = Object.assign(
      { adBlock: true, allowLocalNetwork: false },
      scriptConfig,
      options || {},
    );
    var origin = location.origin;
    return {
      ready: true,
      init: () => Promise.resolve(),
      request: async (remote, method, body, headers, signal) => {
        // One retry for idempotent requests: a transient transport or
        // upstream failure otherwise surfaces as a hard 502 for the
        // whole subresource. Aborted requests are never retried.
        var idempotent = !method || method === 'GET' || method === 'HEAD';
        try {
          return await requestOnce(remote, method, body, headers, signal);
        } catch (error) {
          if (!idempotent || signal?.aborted) throw error;
          return requestOnce(remote, method, body, headers, signal);
        }
      },
      connect: (url, protocols, requestHeaders, onopen, onmessage, onclose, onerror) => {
        var wsUrl = `${(location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host}/api/browser/ws`;
        var socket = new WebSocket(wsUrl);
        socket.binaryType = 'arraybuffer';
        var opened = false;
        var closed = false;
        var queue = [];
        var controlPrefix = '\u0000dockflow:';
        socket.onopen = () => {
          socket.send(
            JSON.stringify({
              target: String(url),
              protocols: protocols || [],
              headers: requestHeaders || [],
            }),
          );
        };
        socket.onmessage = (event) => {
          if (typeof event.data === 'string' && event.data.indexOf(controlPrefix) === 0) {
            var control;
            try {
              control = JSON.parse(event.data.slice(controlPrefix.length));
            } catch (_e) {
              return;
            }
            if (control.type === 'open') {
              opened = true;
              onopen(control.protocol || '', '');
              queue.forEach((data) => {
                socket.send(data);
              });
              queue = [];
            } else if (control.type === 'close') {
              if (!closed) {
                closed = true;
                onclose(control.code || 1000, control.reason || '');
              }
            } else if (control.type === 'error') {
              onerror(control.error || 'upstream error');
            }
            return;
          }
          onmessage(event.data);
        };
        socket.onclose = (event) => {
          if (!closed) {
            closed = true;
            onclose(event.code || 1006, event.reason || '');
          }
        };
        socket.onerror = () => {
          onerror('Dockflow websocket relay error');
        };
        return [
          (data) => {
            if (opened && socket.readyState === WebSocket.OPEN) socket.send(data);
            else queue.push(data);
          },
          (code, reason) => {
            closed = true;
            try {
              socket.close(code || 1000, reason || '');
            } catch (_e) {
              /* already closed */
            }
          },
        ];
      },
    };

    async function requestOnce(remote, method, body, headers, signal) {
      var response = await fetch(`${origin}/api/browser/fetch`, {
        method: 'POST',
        credentials: 'same-origin',
        signal: signal,
        headers: {
          'content-type': 'application/json',
          'x-dockflow-adblock': config.adBlock ? '1' : '0',
          'x-dockflow-allow-local': config.allowLocalNetwork ? '1' : '0',
        },
        body: JSON.stringify({
          url: String(remote),
          method: method || 'GET',
          headers: headers || [],
          bodyBase64: await bodyToBase64(body),
        }),
      });
      if (!response.ok) {
        var detail = '';
        try {
          detail = (await response.json()).error || '';
        } catch (_e) {
          /* non-JSON error */
        }
        throw new Error(`Dockflow transport: ${response.status} ${detail} (${String(remote)})`);
      }
      var payload = await response.arrayBuffer();
      // Framed metadata: [uint32 BE length][JSON][body]. Upstream
      // headers used to ride base64 in a response header, which
      // overflowed the 16 KB Node header limit for header-heavy
      // sites (YouTube) and failed the fetch as a proxy 500/502.
      if (response.headers.get('x-dockflow-frame') === '1') {
        var view = new DataView(payload);
        var metadataLength = view.getUint32(0, false);
        var metadata = JSON.parse(
          new TextDecoder().decode(new Uint8Array(payload, 4, metadataLength)),
        );
        return {
          body: payload.slice(4 + metadataLength),
          headers: metadata.headers || [],
          status: Number(metadata.status || 200),
          statusText: metadata.statusText || '',
        };
      }
      // Legacy header metadata (older server during a rolling update).
      var rawHeaders = [];
      try {
        rawHeaders = JSON.parse(
          new TextDecoder().decode(
            new Uint8Array(bufferFromBase64(response.headers.get('x-dockflow-headers') || 'W10=')),
          ),
        );
      } catch (_e) {
        rawHeaders = [];
      }
      return {
        body: payload,
        headers: rawHeaders,
        status: Number(response.headers.get('x-dockflow-status') || 200),
        statusText: decodeURIComponent(response.headers.get('x-dockflow-status-text') || ''),
      };
    }
  }

  self.__dockflowBrowserTransport = {
    createTransport: createTransport,
    codecEncode: (url) => encodeURIComponent(url),
    codecDecode: (encoded) => {
      try {
        return decodeURIComponent(encoded);
      } catch (_e) {
        return encoded;
      }
    },
    configFromScript: scriptConfig,
  };
})();
