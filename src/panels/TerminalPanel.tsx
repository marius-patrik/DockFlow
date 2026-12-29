import '@xterm/xterm/css/xterm.css';
import { FitAddon } from '@xterm/addon-fit';
import { WebglAddon } from '@xterm/addon-webgl';
import { Terminal } from '@xterm/xterm';
import { Bell, ChevronDown, ChevronUp, Eraser, Search, X } from 'lucide-react';
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Terminal as TerminalAnimated } from '@/components/AnimatedIcon';
import { PanelLoading, SignInRequired } from '@/components/PanelStates';
import { Button } from '@/components/ui/button';
import i18n from '@/i18n';
import { createBellAnnouncer } from '@/lib/accessibility/create-bell-announcer';
import { resolveTerminalScreenReaderMode } from '@/lib/accessibility/resolve-terminal-screen-reader-mode';
import { terminalBellAnnouncement } from '@/lib/accessibility/terminal-bell-announcement';
import { useSession } from '@/lib/auth-client';
import { notifyBackgroundTask } from '@/lib/background-notifications/notify-background-task';
import { openBrowserTab } from '@/lib/browser-engine';
import { readClipboardText, registerClipboardProvider, writeClipboardText } from '@/lib/clipboard';
import { closeSocketQuietly } from '@/lib/close-socket-quietly';
import { useOmnibarContribution } from '@/lib/omnibar';
import { terminalFindMatches } from '@/lib/panel-ux/terminal-find-matches';
import { terminalLinkRanges } from '@/lib/panel-ux/terminal-link-ranges';
import { parseThemeVarNumber } from '@/lib/parse-theme-var-number';
import { endpointWsUrl } from '@/lib/remote-servers/active-endpoint';
import { useSetting } from '@/lib/settings';
import { parseTerminalProfiles } from '@/lib/terminal-profiles/parse-terminal-profiles';
import { resolveTerminalFont } from '@/lib/terminal-profiles/resolve-terminal-font';
import { resolveTerminalLaunch } from '@/lib/terminal-profiles/resolve-terminal-profile';
import {
  applyOsc7Cwd,
  applyShellIntegrationOsc,
  EMPTY_SHELL_INTEGRATION_STATE,
  type ShellIntegrationState,
} from '@/lib/terminal-profiles/shell-integration-state';
import { parseScrollback } from '@/lib/terminal-scrollback/parse-scrollback';
import { scrollbackStorageKey } from '@/lib/terminal-scrollback/scrollback-storage-key';
import { serializeScrollback } from '@/lib/terminal-scrollback/serialize-scrollback';
import { computedThemeVar, themeColorHex } from '@/lib/theme';
import { useToolbarContributions } from '@/lib/toolbar';
import { useAppStore } from '@/store/app-store';

/** Terminal geometry vars (STYLING-ENGINE §T) as xterm options. */
function terminalGeometry() {
  const varNumber = (name: string, fallback: number, min: number, max: number) =>
    parseThemeVarNumber(computedThemeVar(name), fallback, min, max);
  return {
    lineHeight: varNumber('--terminal-line-height', 1, 0.8, 2),
    letterSpacing: varNumber('--terminal-letter-spacing', 0, -2, 4),
    cursorWidth: varNumber('--terminal-cursor-width', 1, 1, 8),
  };
}

function terminalTheme() {
  const v = (name: string, fallback: string) => themeColorHex(name, fallback);
  return {
    background: v('--terminal-background', '#0a0a0a'),
    foreground: v('--terminal-foreground', '#e5e5e5'),
    cursor: v('--terminal-cursor', '#e5e5e5'),
    selectionBackground: v('--terminal-selection', '#ffffff33'),
    black: v('--terminal-black', '#000000'),
    red: v('--terminal-red', '#cd3131'),
    green: v('--terminal-green', '#0dbc79'),
    yellow: v('--terminal-yellow', '#e5e510'),
    blue: v('--terminal-blue', '#2472c8'),
    magenta: v('--terminal-magenta', '#bc3fbc'),
    cyan: v('--terminal-cyan', '#11a8cd'),
    white: v('--terminal-white', '#e5e5e5'),
    brightBlack: v('--terminal-bright-black', '#666666'),
    brightRed: v('--terminal-bright-red', '#f14c4c'),
    brightGreen: v('--terminal-bright-green', '#23d18b'),
    brightYellow: v('--terminal-bright-yellow', '#f5f543'),
    brightBlue: v('--terminal-bright-blue', '#3b8eea'),
    brightMagenta: v('--terminal-bright-magenta', '#d670d6'),
    brightCyan: v('--terminal-bright-cyan', '#29b8db'),
    brightWhite: v('--terminal-bright-white', '#ffffff'),
  };
}

export function TerminalPanel() {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const webglAddonRef = useRef<WebglAddon | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const { data: session, isPending } = useSession();
  const [connection, setConnection] = useState<'connecting' | 'connected' | 'disconnected'>(
    'connecting',
  );
  const [reconnectNonce, setReconnectNonce] = useState(0);
  // Depend on the user id, not the session object: Better Auth replaces
  // the object on refetch (window focus), which would tear down the
  // terminal + PTY and reconnect on every focus.
  const userId = session?.user.id;
  const fontSize = useSetting<number>('terminal.fontSize');
  const cursorStyle = useSetting<string>('terminal.cursorStyle');
  const cursorBlink = useSetting<boolean>('terminal.cursorBlink');
  const scrollback = useSetting<number>('terminal.scrollback');
  const renderer = useSetting<string>('terminal.renderer');
  const shell = useSetting<string>('terminal.shell');
  const profilesSetting = useSetting<string>('terminal.profiles');
  const defaultProfile = useSetting<string>('terminal.defaultProfile');
  const shellIntegration = useSetting<boolean>('terminal.shellIntegration') === true;
  const screenReaderMode = resolveTerminalScreenReaderMode(
    useSetting<boolean>('terminal.screenReaderMode'),
  );
  const screenReaderModeRef = useRef(screenReaderMode);
  screenReaderModeRef.current = screenReaderMode;
  const [pickedProfile, setPickedProfile] = useState<string | null>(null);
  const [bell, setBell] = useState(false);
  const [bellCount, setBellCount] = useState(0);
  const bellAnnounce = useSetting<boolean>('terminal.bellAnnounce') === true;
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [findIndex, setFindIndex] = useState(0);
  const [findMatches, setFindMatches] = useState<ReturnType<typeof terminalFindMatches>>([]);
  const [integrationState, setIntegrationState] = useState<ShellIntegrationState>(
    EMPTY_SHELL_INTEGRATION_STATE,
  );
  const profiles = useMemo(() => parseTerminalProfiles(profilesSetting), [profilesSetting]);
  const launch = useMemo(
    () =>
      resolveTerminalLaunch({
        profiles,
        pickedProfile,
        defaultProfile,
        shellSetting: shell,
      }),
    [profiles, pickedProfile, defaultProfile, shell],
  );
  const launchKey = JSON.stringify([launch.shell, launch.args, shellIntegration]);
  const fontFamilySetting = useSetting<string>('terminal.fontFamily');
  const editorFontFamilySetting = useSetting<string>('editor.fontFamily');
  const copyOnSelection = useSetting<boolean>('terminal.copyOnSelection') === true;
  const copyOnSelectionRef = useRef(copyOnSelection);
  copyOnSelectionRef.current = copyOnSelection;
  const resolvedTheme = useAppStore((state) => state.resolvedTheme);
  const themeVars = useSetting<unknown>('appearance.themeVars');

  // WebGL renderer with DOM fallback: unsupported GPU or a lost context
  // disposes the addon and xterm falls back to its DOM renderer.
  const loadWebglRenderer = useCallback((terminal: Terminal) => {
    if (webglAddonRef.current) return;
    try {
      const addon = new WebglAddon();
      addon.onContextLoss(() => {
        addon.dispose();
        if (webglAddonRef.current === addon) webglAddonRef.current = null;
      });
      terminal.loadAddon(addon);
      webglAddonRef.current = addon;
    } catch {
      webglAddonRef.current = null;
    }
  }, []);

  // An Effect Event: reconnect only on session/shell/reconnect nonce;
  // the other settings are read at connect time and apply live below,
  // so their identity changing must not tear down the PTY.
  const connectTerminal = useEffectEvent(() => {
    if (!userId) return;
    const container = containerRef.current;
    if (!container) return;

    const terminal = new Terminal({
      cursorBlink: cursorBlink !== false,
      cursorStyle: cursorStyle === 'bar' || cursorStyle === 'underline' ? cursorStyle : 'block',
      fontFamily: resolveTerminalFont(
        fontFamilySetting,
        editorFontFamilySetting,
        computedThemeVar('--font-mono'),
      ),
      fontSize: typeof fontSize === 'number' ? fontSize : 13,
      // Cap scrollback: renderer memory cost grows with it.
      scrollback: Math.min(
        50000,
        Math.max(100, typeof scrollback === 'number' ? scrollback : 5000),
      ),
      smoothScrollDuration: 0,
      screenReaderMode: screenReaderModeRef.current,
      theme: terminalTheme(),
      ...terminalGeometry(),
    });
    const fitAddon = new FitAddon();
    terminal.loadAddon(fitAddon);
    terminalRef.current = terminal;
    terminal.open(container);
    if (renderer !== 'dom') loadWebglRenderer(terminal);
    fitAddon.fit();

    // Crash/reload recovery (UX §12): replay the previous session's
    // plain-text scrollback (account-scoped, capped, expiring), then
    // keep it updated while output arrives.
    const scrollbackKey = scrollbackStorageKey(userId);
    try {
      const recovered = parseScrollback(window.localStorage.getItem(scrollbackKey), Date.now());
      if (recovered.length > 0) {
        for (const line of recovered) terminal.writeln(line);
        terminal.writeln(i18n.t('dataLoss.scrollbackRecovered'));
      }
    } catch {
      // Recovery is a convenience, never a crash.
    }
    let lastScrollbackSignature = '';
    const persistScrollback = () => {
      try {
        const buffer = terminal.buffer.active;
        const signature = `${buffer.length}:${buffer.cursorY}:${buffer.cursorX}`;
        if (signature === lastScrollbackSignature) return;
        lastScrollbackSignature = signature;
        const lines: string[] = [];
        for (let i = 0; i < buffer.length; i += 1) {
          lines.push(buffer.getLine(i)?.translateToString(true) ?? '');
        }
        const serialized = serializeScrollback(lines, Date.now());
        if (serialized) window.localStorage.setItem(scrollbackKey, serialized);
      } catch {
        // Quota/private mode: scrollback simply does not persist.
      }
    };
    const scrollbackTimer = window.setInterval(persistScrollback, 5000);
    window.addEventListener('pagehide', persistScrollback);

    const params = new URLSearchParams();
    if (launch.shell) params.set('shell', launch.shell);
    if (launch.args.length > 0) params.set('args', JSON.stringify(launch.args));
    if (shellIntegration) params.set('shellIntegration', '1');
    const terminalHost = sessionStorage.getItem('dockflow-terminal-host');
    if (terminalHost) params.set('hostId', terminalHost);
    const query = params.toString();
    let socket: WebSocket | null = null;
    let disposed = false;

    let sentCols = 0;
    let sentRows = 0;
    const sendResize = (cols: number, rows: number) => {
      // Dedupe: identical resizes still SIGWINCH the shell into a redraw.
      if (cols === sentCols && rows === sentRows) return;
      if (!socket || socket.readyState !== WebSocket.OPEN) return;
      sentCols = cols;
      sentRows = rows;
      socket.send(JSON.stringify({ type: 'resize', cols, rows }));
    };
    setConnection('connecting');
    // Defer the connect one tick: a StrictMode mount-unmount-remount
    // (or a panel closed in the frame it opened) cancels in cleanup
    // before any socket exists, so the console never logs "WebSocket
    // is closed before the connection is established" and no PTY is
    // spawned just to be killed. An unmount during the handshake
    // itself goes through closeSocketQuietly for the same reason.
    const connectTimer = setTimeout(() => {
      if (disposed) return;
      const current = new WebSocket(endpointWsUrl(`/api/terminal${query ? `?${query}` : ''}`));
      socket = current;
      current.binaryType = 'arraybuffer';
      socketRef.current = current;
      current.onopen = () => {
        if (disposed) return;
        setConnection('connected');
        sendResize(terminal.cols, terminal.rows);
        terminal.focus();
      };
      current.onmessage = (event) => {
        if (disposed) return;
        // Write immediately: server already coalesces bursts, and xterm's
        // write buffer time-slices parsing. No client-side batching delay.
        if (typeof event.data === 'string') terminal.write(event.data);
        else terminal.write(new Uint8Array(event.data as ArrayBuffer));
      };
      current.onclose = () => {
        if (disposed) return;
        setConnection('disconnected');
        terminal.writeln('\r\n[terminal disconnected]');
      };
      current.onerror = () => {
        if (!disposed) setConnection('disconnected');
      };
    }, 0);

    // Shell integration (OSC 633 + OSC 7): cwd / last exit readout.
    // A long command finishing notifies with a deep link when the
    // user is elsewhere (§13): Enter starts the clock, OSC 633 D
    // (command finished) stops it; the threshold setting filters
    // quick runs, and watching the terminal is its own notification.
    setIntegrationState(EMPTY_SHELL_INTEGRATION_STATE);
    let integration = EMPTY_SHELL_INTEGRATION_STATE;
    let commandStartedAt: number | null = null;
    const oscDisposables = shellIntegration
      ? [
          terminal.parser.registerOscHandler(633, (payload) => {
            const wasPromptSeen = integration.promptSeen;
            integration = applyShellIntegrationOsc(integration, payload);
            setIntegrationState(integration);
            if ((payload === 'D' || payload.startsWith('D;')) && wasPromptSeen) {
              const startedAt = commandStartedAt;
              commandStartedAt = null;
              if (startedAt !== null && integration.lastExitCode !== null) {
                const failed = integration.lastExitCode !== 0;
                notifyBackgroundTask({
                  panelId: 'terminal',
                  outcome: failed ? 'failed' : 'complete',
                  title: i18n.t(
                    failed ? 'terminalPanel.commandFailed' : 'terminalPanel.commandFinished',
                  ),
                  description: [
                    i18n.t('terminalPanel.exitCode', { code: integration.lastExitCode }),
                    integration.cwd ?? undefined,
                  ]
                    .filter(Boolean)
                    .join(' · '),
                  openLabel: i18n.t('terminalPanel.openTerminal'),
                  durationMs: Date.now() - startedAt,
                });
              }
            }
            return true;
          }),
          terminal.parser.registerOscHandler(7, (payload) => {
            integration = applyOsc7Cwd(integration, payload);
            setIntegrationState(integration);
            return true;
          }),
        ]
      : [];

    const encoder = new TextEncoder();
    const selectionDisposable = terminal.onSelectionChange(() => {
      if (!copyOnSelectionRef.current) return;
      const text = terminal.getSelection();
      if (text) void writeClipboardText(text, { source: 'Terminal' });
    });
    // Coalesce bell bursts (PR #731): first bell announces at once,
    // bells inside the quiet window fold into one counted follow-up
    // so a ringing loop never floods the live region.
    const bellAnnouncer = createBellAnnouncer((count) => setBellCount((total) => total + count));
    const bellDisposable = terminal.onBell(() => {
      setBell(true);
      bellAnnouncer.ring();
    });
    const linkDisposable = terminal.registerLinkProvider({
      provideLinks: (lineNumber, callback) => {
        const text = terminal.buffer.active.getLine(lineNumber - 1)?.translateToString(true) ?? '';
        callback(
          terminalLinkRanges(text).map((range) => ({
            range: {
              start: { x: range.start + 1, y: lineNumber },
              end: { x: range.end, y: lineNumber },
            },
            text: range.url,
            activate: () => openBrowserTab({ url: range.url }),
          })),
        );
      },
    });
    const dataDisposable = terminal.onData((data) => {
      if (data.includes('\r') && commandStartedAt === null) commandStartedAt = Date.now();
      if (!socket || socket.readyState !== WebSocket.OPEN) return;
      // Focus trap: while a modal (palette/dialog) is open, keystrokes
      // must never reach the PTY even if the terminal kept focus.
      if (document.querySelector('[data-slot="dialog-content"]')) return;
      // Binary frame = raw input; server writes it straight to the PTY.
      socket.send(encoder.encode(data));
    });
    const resizeDisposable = terminal.onResize(({ cols, rows }) => sendResize(cols, rows));

    const disposeClipboard = registerClipboardProvider(container, {
      canCut: () => false,
      canCopy: () => terminal.hasSelection(),
      canPaste: () => true,
      canSelectAll: () => true,
      copy: async () => {
        const text = terminal.getSelection();
        if (text) await writeClipboardText(text, { source: 'Terminal' });
        terminal.focus();
      },
      paste: async () => {
        const text = await readClipboardText();
        if (text) terminal.paste(text);
        terminal.focus();
      },
      selectAll: () => {
        terminal.selectAll();
        terminal.focus();
      },
    });

    // Fit at most once per frame and only on real size change:
    // ResizeObserver storms during drags otherwise refit + SIGWINCH
    // the shell continuously.
    let lastWidth = 0;
    let lastHeight = 0;
    let fitFrame = 0;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || (rect.width === lastWidth && rect.height === lastHeight)) return;
      lastWidth = rect.width;
      lastHeight = rect.height;
      if (fitFrame) return;
      fitFrame = requestAnimationFrame(() => {
        fitFrame = 0;
        fitAddon.fit();
      });
    });
    observer.observe(container);

    return () => {
      persistScrollback();
      window.clearInterval(scrollbackTimer);
      window.removeEventListener('pagehide', persistScrollback);
      disposeClipboard();
      if (fitFrame) cancelAnimationFrame(fitFrame);
      observer.disconnect();
      dataDisposable.dispose();
      for (const disposable of oscDisposables) disposable.dispose();
      selectionDisposable.dispose();
      bellDisposable.dispose();
      bellAnnouncer.dispose();
      linkDisposable.dispose();
      resizeDisposable.dispose();
      disposed = true;
      clearTimeout(connectTimer);
      closeSocketQuietly(socket);
      if (socketRef.current === socket) socketRef.current = null;
      webglAddonRef.current?.dispose();
      webglAddonRef.current = null;
      terminal.dispose();
      terminalRef.current = null;
    };
    // Settings are read at (re)connect; live option updates happen below,
    // changing the resolved launch (shell/profile/integration) reconnects.
  });
  useEffect(() => {
    void [userId, launchKey, reconnectNonce]; // trigger only: event reads latest values
    return connectTerminal();
  }, [userId, launchKey, reconnectNonce]);

  // Renderer setting applies live without reconnecting the PTY.
  useEffect(() => {
    const terminal = terminalRef.current;
    if (!terminal) return;
    if (renderer === 'dom') {
      webglAddonRef.current?.dispose();
      webglAddonRef.current = null;
    } else {
      loadWebglRenderer(terminal);
    }
  }, [renderer, loadWebglRenderer]);

  useEffect(() => {
    void [resolvedTheme, themeVars]; // trigger only: themeVars re-applies theme from CSS vars
    const terminal = terminalRef.current;
    if (!terminal) return;
    if (typeof fontSize === 'number') terminal.options.fontSize = fontSize;
    if (cursorStyle === 'bar' || cursorStyle === 'underline' || cursorStyle === 'block') {
      terminal.options.cursorStyle = cursorStyle;
    }
    terminal.options.cursorBlink = cursorBlink !== false;
    terminal.options.screenReaderMode = screenReaderMode;
    if (typeof scrollback === 'number') {
      terminal.options.scrollback = Math.min(50000, Math.max(100, scrollback));
    }
    terminal.options.theme = terminalTheme();
    terminal.options.fontFamily =
      (typeof fontFamilySetting === 'string' && fontFamilySetting.trim()) ||
      computedThemeVar('--font-mono') ||
      terminal.options.fontFamily ||
      'monospace';
    const geometry = terminalGeometry();
    terminal.options.lineHeight = geometry.lineHeight;
    terminal.options.letterSpacing = geometry.letterSpacing;
    terminal.options.cursorWidth = geometry.cursorWidth;
  }, [
    fontSize,
    cursorStyle,
    cursorBlink,
    scrollback,
    resolvedTheme,
    themeVars,
    fontFamilySetting,
    screenReaderMode,
  ]);

  // Custom context-menu shell actions: openPanel('terminal') then this
  // event; queue briefly if the PTY socket is still connecting.
  useEffect(() => {
    const onRun = (event: Event) => {
      const command = (event as CustomEvent<{ command?: string | undefined }>).detail?.command;
      if (!command) return;
      let attempts = 0;
      const send = () => {
        const socket = socketRef.current;
        if (socket?.readyState === WebSocket.OPEN) {
          socket.send(new TextEncoder().encode(`${command}\r`));
        } else if (attempts++ < 20) {
          setTimeout(send, 250);
        }
      };
      send();
    };
    window.addEventListener('dockflow:terminal-run', onRun);
    return () => window.removeEventListener('dockflow:terminal-run', onRun);
  }, []);

  // Omnibar command input: submit writes the line + CR to the PTY as one
  // input frame (echoes in the terminal on submit, not while typing).
  useOmnibarContribution('terminal', {
    placeholder: t('omnibar.terminalPlaceholder', {
      defaultValue: 'Run command in terminal…',
    }),
    modeLabel: t('terminal'),
    icon: TerminalAnimated,
    disabled: !session,
    clearOnSubmit: true,
    submitLabel: t('omnibar.run', { defaultValue: 'Run' }),
    onSubmit: (value) => {
      const socket = socketRef.current;
      if (socket?.readyState === WebSocket.OPEN) {
        socket.send(new TextEncoder().encode(`${value}\r`));
      }
    },
  });

  const runFind = (query: string, index: number) => {
    const terminal = terminalRef.current;
    if (!terminal) return;
    const lines: string[] = [];
    const buffer = terminal.buffer.active;
    for (let line = 0; line < buffer.length; line++) {
      lines.push(buffer.getLine(line)?.translateToString(true) ?? '');
    }
    const matches = terminalFindMatches(lines, query);
    setFindMatches(matches);
    if (matches.length === 0) {
      setFindIndex(0);
      return;
    }
    const next = ((index % matches.length) + matches.length) % matches.length;
    setFindIndex(next);
    const match = matches[next];
    if (!match) return;
    terminal.scrollToLine(match.line);
    terminal.select(match.column, match.line, match.length);
  };
  const findAction = {
    id: 'terminal.find',
    label: t('panelUx.terminalFind'),
    icon: Search,
    disabled: !session,
    onSelect: () => setFindOpen(true),
  };
  const clearAction = {
    id: 'terminal.clear',
    label: t('terminalPanel.clear'),
    icon: Eraser,
    disabled: !session,
    onSelect: () => terminalRef.current?.clear(),
  };
  // One launcher per defined profile (terminal.profiles); picking one
  // reconnects with it, Default clears the pick.
  const profileActions =
    profiles.length === 0
      ? []
      : [
          {
            id: 'terminal.profile.default',
            label: t('terminalPanel.newDefault'),
            icon: TerminalAnimated,
            disabled: !session,
            checked: pickedProfile === null,
            separatorBefore: true,
            onSelect: () => {
              setPickedProfile(null);
              setReconnectNonce((n) => n + 1);
            },
          },
          ...profiles.map((profile) => ({
            id: `terminal.profile.${profile.name}`,
            label: t('terminalPanel.newWithProfile', { name: profile.name }),
            icon: TerminalAnimated,
            disabled: !session,
            checked: launch.profileName === profile.name,
            onSelect: () => {
              setPickedProfile(profile.name);
              setReconnectNonce((n) => n + 1);
            },
          })),
        ];
  useToolbarContributions('terminal', {
    menus: {
      panel: {
        label: 'Terminal',
        items: [findAction, clearAction, ...profileActions],
      },
    },
    context: [findAction, clearAction, ...profileActions],
    actions: [findAction, clearAction],
  });

  if (isPending) return <PanelLoading label="Loading terminal…" />;
  if (!session) {
    return <SignInRequired description="Sign in to open a shell session in the workspace." />;
  }

  return (
    <div className="relative h-full w-full bg-(--terminal-background)">
      <div
        ref={containerRef}
        className="h-full w-full"
        style={{
          paddingInline: 'var(--terminal-padding-x)',
          paddingBlock: 'var(--terminal-padding-y)',
        }}
      />
      <span role="status" aria-live="polite" className="sr-only">
        {terminalBellAnnouncement(bellAnnounce, bellCount, t('panelUx.terminalBell'))}
      </span>
      {bell ? (
        <button
          type="button"
          onClick={() => {
            setBell(false);
            setBellCount(0);
            terminalRef.current?.focus();
          }}
          className="absolute top-3 right-3 flex items-center gap-1.5 rounded-md border bg-background/90 px-2.5 py-1.5 text-xs shadow-sm backdrop-blur"
        >
          <Bell className="size-3.5" /> {t('panelUx.terminalBell')}
        </button>
      ) : null}
      {findOpen ? (
        <div className="absolute top-3 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-md border bg-background/95 px-2 py-1.5 shadow-sm backdrop-blur">
          <input
            ref={(element) => element?.focus()}
            value={findQuery}
            onChange={(event) => {
              setFindQuery(event.target.value);
              runFind(event.target.value, 0);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') runFind(findQuery, findIndex + (event.shiftKey ? -1 : 1));
              if (event.key === 'Escape') {
                setFindOpen(false);
                terminalRef.current?.focus();
              }
            }}
            placeholder={t('panelUx.terminalFindPlaceholder')}
            aria-label={t('panelUx.terminalFind')}
            className="h-7 w-44 rounded-md border border-border bg-background px-2 text-xs outline-none focus-visible:ring-(length:--ring-width) focus-visible:ring-ring/50"
          />
          <span role="status" className="min-w-14 text-center text-caption text-muted-foreground">
            {findQuery
              ? findMatches.length > 0
                ? t('panelUx.terminalFindCount', {
                    current: findIndex + 1,
                    total: findMatches.length,
                  })
                : t('panelUx.terminalFindNone')
              : ''}
          </span>
          <button
            type="button"
            aria-label={t('panelUx.terminalFindPrevious')}
            onClick={() => runFind(findQuery, findIndex - 1)}
            className="flex size-6 items-center justify-center rounded-md hover:bg-accent"
          >
            <ChevronUp className="size-3.5" />
          </button>
          <button
            type="button"
            aria-label={t('panelUx.terminalFindNext')}
            onClick={() => runFind(findQuery, findIndex + 1)}
            className="flex size-6 items-center justify-center rounded-md hover:bg-accent"
          >
            <ChevronDown className="size-3.5" />
          </button>
          <button
            type="button"
            aria-label={t('panelUx.terminalFindClose')}
            onClick={() => {
              setFindOpen(false);
              terminalRef.current?.focus();
            }}
            className="flex size-6 items-center justify-center rounded-md hover:bg-accent"
          >
            <X className="size-3.5" />
          </button>
        </div>
      ) : null}
      <TerminalConnectionBadge
        connection={connection}
        onReconnect={() => setReconnectNonce((n) => n + 1)}
      />
      {shellIntegration && integrationState.cwd ? (
        <div
          role="status"
          className="absolute bottom-3 left-3 flex max-w-[70%] items-center gap-2 rounded-md border bg-background/90 px-2.5 py-1.5 text-xs shadow-(--shadow-sm) backdrop-blur"
        >
          <span className="truncate font-mono">{integrationState.cwd}</span>
          {integrationState.lastExitCode !== null ? (
            <span
              className={
                integrationState.lastExitCode === 0
                  ? 'shrink-0 text-muted-foreground'
                  : 'shrink-0 text-destructive'
              }
            >
              {t('terminalPanel.exitCode', { code: integrationState.lastExitCode })}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function TerminalConnectionBadge({
  connection,
  onReconnect,
}: {
  connection: 'connecting' | 'connected' | 'disconnected';
  onReconnect: () => void;
}) {
  if (connection === 'connected') return null;
  return (
    <div
      role="status"
      className="absolute right-3 bottom-3 flex items-center gap-2 rounded-md border bg-background/90 px-2.5 py-1.5 text-xs shadow-(--shadow-sm) backdrop-blur"
    >
      <span
        className={
          connection === 'connecting'
            ? 'size-2 animate-pulse rounded-full bg-[var(--warning)]'
            : 'size-2 rounded-full bg-destructive'
        }
      />
      {connection === 'connecting' ? 'Connecting to shell…' : 'Terminal disconnected'}
      {connection === 'disconnected' ? (
        <Button size="sm" variant="outline" className="h-6 px-2 text-xs" onClick={onReconnect}>
          Reconnect
        </Button>
      ) : null}
    </div>
  );
}
