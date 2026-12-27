import { FitAddon } from '@xterm/addon-fit';
import { Terminal } from '@xterm/xterm';
import { Eraser } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useSession } from '@/lib/auth-client';
import { useSetting } from '@/lib/settings';
import { useToolbarContributions } from '@/lib/toolbar';
import { useAppStore } from '@/store/app-store';

export function TerminalPanel() {
  const containerRef = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const { data: session, isPending } = useSession();
  const fontSize = useSetting<number>('terminal.fontSize');
  const cursorStyle = useSetting<string>('terminal.cursorStyle');
  const cursorBlink = useSetting<boolean>('terminal.cursorBlink');
  const scrollback = useSetting<number>('terminal.scrollback');
  const shell = useSetting<string>('terminal.shell');
  const resolvedTheme = useAppStore((state) => state.resolvedTheme);

  // biome-ignore lint/correctness/useExhaustiveDependencies: reconnect only on session/shell; other settings apply live below
  useEffect(() => {
    if (!session) return;
    const container = containerRef.current;
    if (!container) return;

    const terminal = new Terminal({
      cursorBlink: cursorBlink !== false,
      cursorStyle: cursorStyle === 'bar' || cursorStyle === 'underline' ? cursorStyle : 'block',
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
      fontSize: typeof fontSize === 'number' ? fontSize : 13,
      scrollback: typeof scrollback === 'number' ? scrollback : 5000,
      theme:
        resolvedTheme === 'dark'
          ? { background: '#0a0a0a', foreground: '#e5e5e5' }
          : { background: '#ffffff', foreground: '#171717' },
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

    const observer = new ResizeObserver(() => fitAddon.fit());
    observer.observe(container);

    return () => {
      observer.disconnect();
      dataDisposable.dispose();
      resizeDisposable.dispose();
      socket.close();
      terminal.dispose();
      terminalRef.current = null;
    };
    // Settings are read at (re)connect; live option updates happen below,
    // changing shell reconnects the session.
  }, [session, shell]);

  useEffect(() => {
    const terminal = terminalRef.current;
    if (!terminal) return;
    if (typeof fontSize === 'number') terminal.options.fontSize = fontSize;
    if (cursorStyle === 'bar' || cursorStyle === 'underline' || cursorStyle === 'block') {
      terminal.options.cursorStyle = cursorStyle;
    }
    terminal.options.cursorBlink = cursorBlink !== false;
    if (typeof scrollback === 'number') terminal.options.scrollback = scrollback;
    terminal.options.theme =
      resolvedTheme === 'dark'
        ? { background: '#0a0a0a', foreground: '#e5e5e5' }
        : { background: '#ffffff', foreground: '#171717' };
  }, [fontSize, cursorStyle, cursorBlink, scrollback, resolvedTheme]);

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

  return (
    <div
      ref={containerRef}
      className={`h-full w-full p-2 ${resolvedTheme === 'dark' ? 'bg-[#0a0a0a]' : 'bg-white'}`}
    />
  );
}
