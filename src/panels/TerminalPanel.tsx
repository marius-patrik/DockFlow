import { FitAddon } from '@xterm/addon-fit';
import { Terminal } from '@xterm/xterm';
import { Eraser } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Terminal as TerminalAnimated } from '@/components/AnimatedIcon';
import { useSession } from '@/lib/auth-client';
import { readClipboardText, registerClipboardProvider, writeClipboardText } from '@/lib/clipboard';
import { useOmnibarContribution } from '@/lib/omnibar';
import { useSetting } from '@/lib/settings';
import { computedThemeVar, themeColorHex } from '@/lib/theme';
import { useToolbarContributions } from '@/lib/toolbar';
import { useAppStore } from '@/store/app-store';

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
  const socketRef = useRef<WebSocket | null>(null);
  const { data: session, isPending } = useSession();
  const fontSize = useSetting<number>('terminal.fontSize');
  const cursorStyle = useSetting<string>('terminal.cursorStyle');
  const cursorBlink = useSetting<boolean>('terminal.cursorBlink');
  const scrollback = useSetting<number>('terminal.scrollback');
  const shell = useSetting<string>('terminal.shell');
  const resolvedTheme = useAppStore((state) => state.resolvedTheme);
  const themeVars = useSetting<unknown>('appearance.themeVars');

  // biome-ignore lint/correctness/useExhaustiveDependencies: reconnect only on session/shell; other settings apply live below
  useEffect(() => {
    if (!session) return;
    const container = containerRef.current;
    if (!container) return;

    const terminal = new Terminal({
      cursorBlink: cursorBlink !== false,
      cursorStyle: cursorStyle === 'bar' || cursorStyle === 'underline' ? cursorStyle : 'block',
      fontFamily: computedThemeVar('--font-mono') || 'ui-monospace, monospace',
      fontSize: typeof fontSize === 'number' ? fontSize : 13,
      scrollback: typeof scrollback === 'number' ? scrollback : 5000,
      theme: terminalTheme(),
    });
    const fitAddon = new FitAddon();
    terminal.loadAddon(fitAddon);
    terminalRef.current = terminal;
    terminal.open(container);
    fitAddon.fit();

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const shellParam = shell ? `?shell=${encodeURIComponent(shell)}` : '';
    const socket = new WebSocket(`${protocol}//${window.location.host}/api/terminal${shellParam}`);
    socket.binaryType = 'arraybuffer';
    socketRef.current = socket;

    socket.onopen = () => {
      socket.send(JSON.stringify({ type: 'resize', cols: terminal.cols, rows: terminal.rows }));
    };
    socket.onmessage = (event) => {
      if (typeof event.data === 'string') terminal.write(event.data);
      else terminal.write(new Uint8Array(event.data as ArrayBuffer));
    };
    socket.onclose = () => terminal.writeln('\r\n[terminal disconnected]');

    const dataDisposable = terminal.onData((data) => {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: 'input', data }));
      }
    });
    const resizeDisposable = terminal.onResize(({ cols, rows }) => {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: 'resize', cols, rows }));
      }
    });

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

    const observer = new ResizeObserver(() => fitAddon.fit());
    observer.observe(container);

    return () => {
      disposeClipboard();
      observer.disconnect();
      dataDisposable.dispose();
      resizeDisposable.dispose();
      socket.close();
      if (socketRef.current === socket) socketRef.current = null;
      terminal.dispose();
      terminalRef.current = null;
    };
    // Settings are read at (re)connect; live option updates happen below,
    // changing shell reconnects the session.
  }, [session, shell]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: themeVars re-applies theme from CSS vars
  useEffect(() => {
    const terminal = terminalRef.current;
    if (!terminal) return;
    if (typeof fontSize === 'number') terminal.options.fontSize = fontSize;
    if (cursorStyle === 'bar' || cursorStyle === 'underline' || cursorStyle === 'block') {
      terminal.options.cursorStyle = cursorStyle;
    }
    terminal.options.cursorBlink = cursorBlink !== false;
    if (typeof scrollback === 'number') terminal.options.scrollback = scrollback;
    terminal.options.theme = terminalTheme();
    terminal.options.fontFamily = computedThemeVar('--font-mono') || terminal.options.fontFamily;
  }, [fontSize, cursorStyle, cursorBlink, scrollback, resolvedTheme, themeVars]);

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
        socket.send(JSON.stringify({ type: 'input', data: `${value}\r` }));
      }
    },
  });

  useToolbarContributions('terminal', {
    menus: {
      panel: {
        label: 'Terminal',
        items: [
          {
            id: 'terminal.clear',
            label: 'Clear terminal',
            icon: Eraser,
            disabled: !session,
            onSelect: () => terminalRef.current?.clear(),
          },
        ],
      },
    },
    context: [
      {
        id: 'terminal.clear',
        label: 'Clear terminal',
        icon: Eraser,
        disabled: !session,
        onSelect: () => terminalRef.current?.clear(),
      },
    ],
    actions: [
      {
        id: 'terminal.clear',
        label: 'Clear terminal',
        icon: Eraser,
        disabled: !session,
        onSelect: () => terminalRef.current?.clear(),
      },
    ],
  });

  if (!isPending && !session) {
    return (
      <div className="flex h-full items-center justify-center bg-background p-4 text-sm text-muted-foreground">
        Sign in (top right) to use the terminal.
      </div>
    );
  }

  return <div ref={containerRef} className="h-full w-full bg-(--terminal-background) p-2" />;
}
