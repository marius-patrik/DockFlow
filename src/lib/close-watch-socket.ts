/** Minimal socket surface closeWatchSocket needs (testable without a real WebSocket). */
export interface ClosableWatchSocket {
  readyState: number;
  onopen: ((event: Event) => void) | null;
  onmessage: ((event: MessageEvent) => void) | null;
  onclose: ((event: CloseEvent) => void) | null;
  close(): void;
}

/** WebSocket.CONNECTING, as a literal so this stays importable outside a browser. */
const CONNECTING = 0;

/**
 * Close a watch socket without console spam: closing while CONNECTING
 * logs "WebSocket is closed before the connection is established"
 * (StrictMode remount, endpoint switch, sign-out during handshake),
 * so a connecting socket is silenced and closed the moment it opens.
 * If the handshake fails instead, onclose is already detached and the
 * socket dies on its own — no reconnect is scheduled from here.
 */
export function closeWatchSocket(socket: ClosableWatchSocket | null): void {
  if (!socket) return;
  if (socket.readyState === CONNECTING) {
    socket.onmessage = null;
    socket.onclose = null;
    socket.onopen = () => socket.close();
  } else {
    socket.close();
  }
}
