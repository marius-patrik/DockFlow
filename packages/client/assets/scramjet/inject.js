// biome-ignore-all lint/correctness/noInnerDeclarations: plain runtime script, var scoping is intentional
// biome-ignore-all lint/complexity/useOptionalChain: plain runtime script kept dependency-free and explicit
/*
 * Dockflow browser inject script: runs in every proxied document (and
 * proxied worker) before page scripts. Creates the ScramjetClient,
 * installs hooks, and provides the Dockflow bridge used by the panel
 * and the keychain agent. Protocol is documented in
 * plugins/browser/functions/browser-bridge.ts — keep the two in sync.
 */
(() => {
  // The app origin, captured before Scramjet hooks `location`:
  // every bridge postMessage names it explicitly as targetOrigin.
  var appOrigin = location.origin;
  var isWorker = typeof document === 'undefined';
  var init = { profile: 'normal', prefix: '/scramjet/p/', initHeaders: [], history: [] };
  try {
    var params = new URLSearchParams(location.search);
    // The init payload rides on this script's own URL, not the page URL.
    var scriptSrc = (!isWorker && document.currentScript && document.currentScript.src) || '';
    var scriptParams = new URL(scriptSrc || location.href).searchParams;
    var encoded = scriptParams.get('init');
    if (encoded) {
      var base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
      init = Object.assign(init, JSON.parse(decodeURIComponent(escape(atob(base64)))));
    }
    var workerProfile = scriptParams.get('worker') || params.get('worker');
    if (workerProfile) {
      init.profile = workerProfile;
      init.prefix = workerProfile === 'private' ? '/scramjet/pv/' : '/scramjet/p/';
    }
  } catch (_e) {
    /* fall back to defaults */
  }
  // Profile can also be derived from the proxied URL itself.
  if (location.pathname.indexOf('/scramjet/pv/') === 0) {
    init.profile = 'private';
    init.prefix = '/scramjet/pv/';
  }

  var transport = self.__dockflowBrowserTransport.createTransport({
    adBlock: init.adBlock !== false,
    allowLocalNetwork: init.allowLocalNetwork === true,
  });
  var jar = new self.$scramjet.CookieJar();
  if (init.cookies) {
    try {
      jar.load(init.cookies);
    } catch (_e) {
      /* corrupt cookie dump */
    }
  }

  function postToServiceWorker(message) {
    try {
      var controller = navigator.serviceWorker?.controller;
      if (controller) controller.postMessage(message);
    } catch (_e) {
      /* no SW controller (worker subcontext) */
    }
  }

  function sendSetCookie(cookies) {
    postToServiceWorker({
      type: 'dockflow-browser:set-cookie',
      profile: init.profile,
      cookies: cookies.map((entry) => ({ url: String(entry.url), cookie: entry.cookie })),
    });
    return Promise.resolve();
  }

  function makeContext() {
    var config = JSON.parse(JSON.stringify(self.$scramjet.defaultConfig));
    config.maskedfiles = (config.maskedfiles || []).concat([
      'transport.js',
      'inject.js',
      'scramjet.js',
      // Full asset paths too: inject script URLs carry query strings
      // (?v=, ?init=, ?adblock=), so basename-only masking misses them
      // and the client logs "unrewriteurl: unexpected url" per load.
      '/scramjet/transport.js',
      '/scramjet/inject.js',
      '/api/browser/assets/scramjet.js',
    ]);
    return {
      config: config,
      prefix: new URL(init.prefix, location.origin),
      cookieJar: jar,
      interface: {
        codecEncode: self.__dockflowBrowserTransport.codecEncode,
        codecDecode: self.__dockflowBrowserTransport.codecDecode,
        // Versioned URLs, in sync with sw.js: asset responses are
        // cached for a day, and the bundled scramjet build (embedded
        // wasm + synchronous setWasm) must not be masked by a stale
        // plain-build copy — page-side JS rewriting needs the wasm.
        getInjectScripts: (_meta, _handler, _htmlcontext, script) => [
          script('/scramjet/transport.js?v=3'),
          script('/api/browser/assets/scramjet.js?v=bundled-1'),
          script('/scramjet/inject.js?v=2'),
        ],
        getWorkerInjectScripts: () =>
          'importScripts("/scramjet/transport.js?v=3",' +
          '"/api/browser/assets/scramjet.js?v=bundled-1",' +
          '"/scramjet/inject.js?v=2&worker=' +
          init.profile +
          '");',
      },
    };
  }

  var context = makeContext();

  function createClient(global, clientInit) {
    clientInit = clientInit || {};
    var client = new self.$scramjet.ScramjetClient(global, {
      context: context,
      transport: transport,
      sendSetCookie: sendSetCookie,
      shouldBlockMessageEvent: (event) =>
        Boolean(
          event.data &&
            typeof event.data === 'object' &&
            typeof event.data.type === 'string' &&
            event.data.type.indexOf('dockflow-browser:') === 0,
        ),
      hookSubcontext: (subGlobal) => createClient(subGlobal, { initHeaders: [], history: [] }),
      initHeaders: clientInit.initHeaders || [],
      history: clientInit.history || [],
    });
    client.hook();
    return client;
  }

  var existing = self.$scramjet.SCRAMJETCLIENT && self[self.$scramjet.SCRAMJETCLIENT];
  var client;
  if (existing && typeof existing.syncDocumentInit === 'function') {
    // Installed early via hookSubcontext; just apply document init.
    existing.syncDocumentInit({
      initHeaders: init.initHeaders || [],
      history: init.history || [],
      cookies: init.cookies,
    });
    client = existing;
  } else {
    client = createClient(self, init);
  }

  // Re-sync the cookie jar from the SW (authoritative copy).
  try {
    if (navigator.serviceWorker?.controller) {
      var channel = new MessageChannel();
      channel.port1.onmessage = (event) => {
        if (event.data && typeof event.data.dump === 'string' && event.data.dump) {
          try {
            jar.load(event.data.dump);
          } catch (_e) {
            /* ignore */
          }
        }
      };
      navigator.serviceWorker.controller.postMessage(
        { type: 'dockflow-browser:cookie-sync-request', profile: init.profile },
        [channel.port2],
      );
    }
  } catch (_e) {
    /* cookie sync is best effort */
  }

  if (isWorker) return;
  if (self.__dockflowBrowserBridgeInstalled) return;
  self.__dockflowBrowserBridgeInstalled = true;

  // --- bridge to the Dockflow panel (parent window) -------------------------
  function postEvent(event, payload) {
    try {
      parent.postMessage(
        Object.assign({ type: 'dockflow-browser:event', event: event }, payload || {}),
        appOrigin,
      );
    } catch (_e) {
      /* parent gone */
    }
  }

  function realUrl() {
    try {
      return client.url.href;
    } catch (_e) {
      return location.href;
    }
  }

  var lastUrl = '';
  var lastTitle = '';
  function reportNavigation() {
    var url = realUrl();
    var title = document.title || '';
    if (url !== lastUrl || title !== lastTitle) {
      lastUrl = url;
      lastTitle = title;
      postEvent('navigate', { url: url, title: title });
    }
  }
  try {
    var plugin = new self.$scramjet.Plugin('dockflow-bridge');
    plugin.tap(client.hooks.lifecycle.navigate, () => {
      setTimeout(reportNavigation, 0);
    });
  } catch (_e) {
    /* lifecycle hook unavailable; polling below covers it */
  }
  setInterval(reportNavigation, 500);
  document.addEventListener('DOMContentLoaded', reportNavigation);
  window.addEventListener('load', () => {
    reportNavigation();
    postEvent('load', { url: realUrl(), title: document.title || '' });
  });
  new MutationObserver(reportNavigation).observe(document.documentElement, {
    subtree: true,
    childList: true,
    characterData: true,
  });

  // Extension detection hook (deferred feature; see integration notes).
  postEvent('extension', {
    present: Boolean(self.__dockflowExtension),
    version: self.__dockflowExtension?.version || null,
  });

  // Popups -> new Dockflow browser tab.
  var nativeOpen = window.open;
  window.open = (url, target, _features) => {
    var absolute = url ? new URL(String(url), realUrl()).href : 'about:blank';
    if (/\.pdf($|[?#])/i.test(absolute) && init.pdfHandoff !== false) {
      postEvent('pdf', { url: absolute });
    } else {
      postEvent('popup', { url: absolute, target: target || '_blank' });
    }
    // Minimal fake window so callers checking truthiness don't break.
    return {
      closed: false,
      focus: () => {},
      close: function () {
        this.closed = true;
      },
      postMessage: () => {},
      location: { href: absolute },
    };
  };
  void nativeOpen;

  document.addEventListener(
    'click',
    (event) => {
      var anchor = event.target?.closest?.('a[href]');
      if (!anchor) return;
      var href = anchor.href; // scramjet presents the real URL here
      var absolute;
      try {
        absolute = new URL(href, realUrl()).href;
      } catch (_e) {
        return;
      }
      if (anchor.hasAttribute('download')) {
        event.preventDefault();
        postEvent('download', {
          url: absolute,
          filename: anchor.getAttribute('download') || undefined,
        });
        return;
      }
      if (/\.pdf($|[?#])/i.test(absolute) && init.pdfHandoff !== false) {
        event.preventDefault();
        postEvent('pdf', { url: absolute });
        return;
      }
      if (anchor.target === '_blank' || event.metaKey || event.ctrlKey) {
        event.preventDefault();
        postEvent('popup', { url: absolute, target: '_blank' });
      }
    },
    true,
  );

  // Autofill opportunity detection for the keychain agent.
  var autofillTimer = null;
  document.addEventListener(
    'focusin',
    (event) => {
      var field = event.target;
      if (field?.tagName !== 'INPUT') return;
      var type = (field.getAttribute('type') || 'text').toLowerCase();
      var autocomplete = field.getAttribute('autocomplete') || '';
      var interesting =
        type === 'password' ||
        type === 'email' ||
        /username|current-password|new-password|one-time-code/.test(autocomplete);
      if (!interesting) return;
      clearTimeout(autofillTimer);
      autofillTimer = setTimeout(() => {
        postEvent('autofill-opportunity', {
          url: realUrl(),
          origin: new URL(realUrl()).origin,
          fields: collectFields(),
        });
      }, 150);
    },
    true,
  );

  function collectFields() {
    return Array.prototype.slice
      .call(document.querySelectorAll('input'))
      .filter((field) => {
        var type = (field.getAttribute('type') || 'text').toLowerCase();
        return ['text', 'email', 'password', 'tel', 'number', ''].indexOf(type) !== -1;
      })
      .slice(0, 20)
      .map((field) => ({
        type: (field.getAttribute('type') || 'text').toLowerCase(),
        name: field.getAttribute('name') || '',
        id: field.id || '',
        autocomplete: field.getAttribute('autocomplete') || '',
        placeholder: field.getAttribute('placeholder') || '',
      }));
  }

  function setFieldValue(field, value) {
    var proto =
      field.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    var descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
    if (descriptor?.set) descriptor.set.call(field, value);
    else field.value = value;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function autofill(fields) {
    var filled = 0;
    (fields || []).forEach((spec) => {
      var field = null;
      if (spec.selector) field = document.querySelector(spec.selector);
      if (!field && spec.autocomplete) {
        field = document.querySelector(
          `input[autocomplete="${spec.autocomplete.replace(/"/g, '')}"]`,
        );
      }
      if (!field && spec.name) {
        field = document.querySelector(`input[name="${spec.name.replace(/"/g, '')}"]`);
      }
      if (!field && spec.type) {
        field = document.querySelector(`input[type="${spec.type.replace(/"/g, '')}"]`);
      }
      if (field) {
        setFieldValue(field, spec.value);
        filled += 1;
      }
    });
    return filled;
  }

  // Find in page with highlight marks.
  var findState = { query: '', marks: [], index: -1 };
  function clearFind() {
    findState.marks.forEach((mark) => {
      var parentNode = mark.parentNode;
      if (parentNode) {
        parentNode.replaceChild(document.createTextNode(mark.textContent), mark);
        parentNode.normalize();
      }
    });
    findState = { query: '', marks: [], index: -1 };
  }
  function findInPage(query, direction) {
    if (!query) {
      clearFind();
      return { count: 0, index: -1 };
    }
    if (query !== findState.query) {
      clearFind();
      findState.query = query;
      var lower = query.toLowerCase();
      var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
        acceptNode: (node) => {
          if (!node.nodeValue || node.nodeValue.toLowerCase().indexOf(lower) === -1) {
            return NodeFilter.FILTER_REJECT;
          }
          var parentTag = node.parentNode?.tagName;
          if (parentTag === 'SCRIPT' || parentTag === 'STYLE' || parentTag === 'TEXTAREA') {
            return NodeFilter.FILTER_REJECT;
          }
          return NodeFilter.FILTER_ACCEPT;
        },
      });
      var nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      nodes.slice(0, 500).forEach((node) => {
        var text = node.nodeValue;
        var fragment = document.createDocumentFragment();
        var position = 0;
        var matchAt = text.toLowerCase().indexOf(lower, position);
        while (matchAt !== -1) {
          fragment.appendChild(document.createTextNode(text.slice(position, matchAt)));
          var mark = document.createElement('mark');
          mark.setAttribute('data-dockflow-find', 'true');
          mark.style.background = '#facc15';
          mark.style.color = '#000';
          mark.textContent = text.slice(matchAt, matchAt + query.length);
          fragment.appendChild(mark);
          findState.marks.push(mark);
          position = matchAt + query.length;
          matchAt = text.toLowerCase().indexOf(lower, position);
        }
        fragment.appendChild(document.createTextNode(text.slice(position)));
        node.parentNode.replaceChild(fragment, node);
      });
      findState.index = findState.marks.length > 0 ? 0 : -1;
    } else if (findState.marks.length > 0) {
      findState.index =
        (findState.index + (direction === 'prev' ? -1 : 1) + findState.marks.length) %
        findState.marks.length;
    }
    findState.marks.forEach((mark, index) => {
      mark.style.background = index === findState.index ? '#f97316' : '#facc15';
    });
    var current = findState.marks[findState.index];
    if (current) current.scrollIntoView({ block: 'center' });
    return { count: findState.marks.length, index: findState.index };
  }

  // navigator.credentials override installation point (keychain agent).
  // Requests are forwarded to the parent panel, which relays them to the
  // keychain logic and posts back a serialisable result. See
  // plugins/browser/functions/browser-bridge.ts for the exact protocol.
  var credentialRequests = {};
  function installCredentialsOverride() {
    if (self.__dockflowCredentialsInstalled) return true;
    self.__dockflowCredentialsInstalled = true;
    var original = navigator.credentials;
    function request(operation, options) {
      return new Promise((resolve, reject) => {
        var id = 'cred-' + crypto.randomUUID();
        credentialRequests[id] = { resolve: resolve, reject: reject };
        postEvent('credentials-request', {
          id: id,
          operation: operation,
          url: realUrl(),
          origin: new URL(realUrl()).origin,
          options: serialisableCredentialOptions(options),
        });
        setTimeout(() => {
          if (credentialRequests[id]) {
            delete credentialRequests[id];
            reject(new DOMException('Dockflow keychain timed out', 'NotAllowedError'));
          }
        }, 120000);
      });
    }
    var override = {
      get: (options) => {
        if (options && (options.publicKey || options.password)) return request('get', options);
        return original.get.call(original, options);
      },
      create: (options) => {
        if (options && (options.publicKey || options.password)) return request('create', options);
        return original.create.call(original, options);
      },
      store: (credential) => request('store', { credential: serialisableCredential(credential) }),
      preventSilentAccess: () =>
        original.preventSilentAccess
          ? original.preventSilentAccess.call(original)
          : Promise.resolve(),
    };
    try {
      Object.defineProperty(navigator, 'credentials', {
        value: override,
        configurable: true,
      });
    } catch (_e) {
      return false;
    }
    return true;
  }
  function fromB64url(value) {
    if (!value) return null;
    var base64 = String(value).replaceAll('-', '+').replaceAll('_', '/');
    var binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
  }
  // The host answers with base64url fields; sites expect a
  // PublicKeyCredential-shaped object with ArrayBuffers.
  function rebuildCredential(result) {
    if (!result || typeof result !== 'object' || !result.credentialId) return result || null;
    var response = {
      clientDataJSON: fromB64url(result.clientDataJSON),
    };
    if (result.attestationObject) {
      response.attestationObject = fromB64url(result.attestationObject);
      response.getTransports = () => result.transports || ['internal'];
      response.getAuthenticatorData = () => fromB64url(result.authenticatorData);
      response.getPublicKeyAlgorithm = () => result.publicKeyAlgorithm;
      response.getPublicKey = () => null;
    } else {
      response.authenticatorData = fromB64url(result.authenticatorData);
      response.signature = fromB64url(result.signature);
      response.userHandle = result.userHandle ? fromB64url(result.userHandle) : null;
    }
    return {
      id: result.credentialId,
      rawId: fromB64url(result.credentialId),
      type: 'public-key',
      authenticatorAttachment: 'platform',
      response: response,
      getClientExtensionResults: () => ({}),
    };
  }
  function serialisableCredentialOptions(options) {
    try {
      return JSON.parse(
        JSON.stringify(options, (_key, value) => {
          if (value instanceof ArrayBuffer) {
            return { __dockflowArrayBuffer: Array.from(new Uint8Array(value)) };
          }
          if (ArrayBuffer.isView(value)) {
            return { __dockflowArrayBuffer: Array.from(new Uint8Array(value.buffer)) };
          }
          return value;
        }),
      );
    } catch (_e) {
      return {};
    }
  }
  function serialisableCredential(credential) {
    if (!credential) return null;
    return {
      id: credential.id,
      type: credential.type,
      rawId:
        credential.rawId instanceof ArrayBuffer
          ? Array.from(new Uint8Array(credential.rawId))
          : undefined,
    };
  }

  var erudaVisible = false;
  function toggleEruda(source) {
    if (!self.eruda && source) {
      // Source is fetched by the panel (same-origin asset) and handed
      // over so the proxied page never fetches Dockflow URLs itself.
      new Function(source)();
    }
    if (!self.eruda) return false;
    if (!self.__dockflowErudaInit) {
      self.eruda.init();
      self.__dockflowErudaInit = true;
      erudaVisible = true;
    } else if (erudaVisible) {
      self.eruda.hide();
      erudaVisible = false;
    } else {
      self.eruda.show();
      erudaVisible = true;
    }
    return erudaVisible;
  }

  // Panel commands arrive as postMessage OR as a CustomEvent dispatched
  // on this document: the panel's iframe.contentWindow.postMessage
  // throws through scramjet's window proxy ("reading 'url'"), so the
  // panel dispatches on contentDocument (same-origin) instead.
  function handleBridgeMessage(data) {
    if (!data || typeof data !== 'object') return;
    if (data.type === 'dockflow-browser:credentials-response') {
      var pending = credentialRequests[data.id];
      if (pending) {
        delete credentialRequests[data.id];
        if (data.error) {
          pending.reject(
            new DOMException(
              data.error.message || 'Keychain error',
              data.error.name || 'NotAllowedError',
            ),
          );
        } else {
          pending.resolve(rebuildCredential(data.result));
        }
      }
      return;
    }
    if (data.type !== 'dockflow-browser:command') return;
    var payload = data.payload || {};
    var result;
    try {
      switch (data.command) {
        case 'keybindings-sync': {
          shellBindings = new Set(Array.isArray(payload.bindings) ? payload.bindings : []);
          result = { synced: shellBindings.size };
          break;
        }
        case 'find':
          result = findInPage(payload.query || '', payload.direction);
          break;
        case 'find-clear':
          clearFind();
          result = { count: 0, index: -1 };
          break;
        case 'zoom':
          document.documentElement.style.zoom = String(payload.factor || 1);
          result = { factor: payload.factor || 1 };
          break;
        case 'eruda-toggle':
          result = { visible: toggleEruda(payload.source) };
          break;
        case 'autofill':
          result = { filled: autofill(payload.fields) };
          break;
        case 'credentials-install':
          if (payload.source) new Function(payload.source)();
          result = { installed: installCredentialsOverride() };
          break;
        case 'extension-check':
          result = {
            present: Boolean(self.__dockflowExtension),
            version: self.__dockflowExtension?.version || null,
          };
          break;
        case 'collect-fields':
          result = { fields: collectFields(), url: realUrl() };
          break;
        case 'stop':
          window.stop();
          result = { stopped: true };
          break;
        case 'clipboard-copy': {
          var copySelection = window.getSelection();
          result = { text: copySelection ? copySelection.toString() : '' };
          break;
        }
        case 'clipboard-cut': {
          var cutSelection = window.getSelection();
          var cutText = cutSelection ? cutSelection.toString() : '';
          var cutActive = document.activeElement;
          if (
            cutActive &&
            (cutActive.tagName === 'INPUT' || cutActive.tagName === 'TEXTAREA') &&
            cutActive.selectionStart !== cutActive.selectionEnd
          ) {
            cutText = cutActive.value.slice(cutActive.selectionStart, cutActive.selectionEnd);
            document.execCommand('delete');
          } else if (cutText) {
            document.execCommand('delete');
          }
          result = { text: cutText };
          break;
        }
        case 'clipboard-paste': {
          var pasteActive = document.activeElement;
          var pasted = false;
          if (pasteActive) {
            pasteActive.focus();
            pasted = document.execCommand('insertText', false, payload.text || '');
          }
          result = { pasted: pasted };
          break;
        }
        case 'clipboard-select-all': {
          var allActive = document.activeElement;
          if (allActive && (allActive.tagName === 'INPUT' || allActive.tagName === 'TEXTAREA')) {
            allActive.select();
          } else {
            document.execCommand('selectAll');
          }
          result = { selected: true };
          break;
        }
        default:
          result = { unknownCommand: data.command };
      }
    } catch (error) {
      result = { error: error?.message ? error.message : String(error) };
    }
    if (data.id) {
      parent.postMessage(
        {
          type: 'dockflow-browser:command-result',
          id: data.id,
          command: data.command,
          result: result,
        },
        appOrigin,
      );
    }
  }
  window.addEventListener('message', (event) => handleBridgeMessage(event.data));
  document.addEventListener('dockflow-browser:command', (event) =>
    handleBridgeMessage(event.detail),
  );

  // Forward shell keybindings (Cmd+J, Cmd+K, …) to the panel: keydowns
  // inside this iframe never reach the parent window, so without this
  // every shell shortcut is dead while a page is focused. Only bindings
  // the panel synced via 'keybindings-sync' are intercepted; everything
  // else (Cmd+C, page shortcuts) is left to the page.
  var shellBindings = new Set();
  document.addEventListener(
    'keydown',
    (event) => {
      if (!shellBindings.size) return;
      var key = String(event.key || '').toLowerCase();
      if (['meta', 'control', 'shift', 'alt'].includes(key)) return;
      var parts = [];
      if (event.metaKey || event.ctrlKey) parts.push('mod');
      if (event.altKey) parts.push('alt');
      if (event.shiftKey) parts.push('shift');
      parts.push(key === ' ' ? 'space' : key);
      var binding = parts.join('+');
      if (!shellBindings.has(binding)) return;
      var target = event.target;
      var typing = Boolean(
        target &&
          target.closest &&
          target.closest('input, textarea, [contenteditable="true"], [contenteditable=""]'),
      );
      event.preventDefault();
      event.stopPropagation();
      postEvent('keybinding', { binding: binding, typing: typing });
    },
    true,
  );

  // Forward right-clicks to the panel, which opens Dockflow's global
  // context menu (clipboard section) at the right viewport position.
  document.addEventListener(
    'contextmenu',
    (event) => {
      event.preventDefault();
      var target = event.target;
      var editable =
        target &&
        target.closest &&
        target.closest('input, textarea, [contenteditable="true"], [contenteditable=""]');
      var link = target && target.closest ? target.closest('a[href]') : null;
      var image = target && target.closest ? target.closest('img[src]') : null;
      var selection = window.getSelection();
      var selectionText = selection ? selection.toString() : '';
      if (
        editable &&
        (editable.tagName === 'INPUT' || editable.tagName === 'TEXTAREA') &&
        editable.selectionStart !== editable.selectionEnd
      ) {
        selectionText = editable.value.slice(editable.selectionStart, editable.selectionEnd);
      }
      postEvent('context-menu', {
        x: event.clientX,
        y: event.clientY,
        selection: selectionText,
        editable: Boolean(editable),
        readOnly: Boolean(editable && (editable.readOnly || editable.disabled)),
        sensitive: Boolean(editable && editable.type === 'password'),
        linkUrl: link ? link.href : '',
        imageUrl: image ? image.src : '',
        url: realUrl(),
      });
    },
    true,
  );

  postEvent('ready', { url: realUrl(), title: document.title || '', profile: init.profile });
})();
