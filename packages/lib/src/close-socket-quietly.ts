/** Minimal socket surface closeSocketQuietly needs (testable without a real WebSocket). */
export interface ClosableSocket {
  readyState: number;
  onopen: ((event: Event) => void) | null;
  onmessage: ((event: MessageEvent) => void) | null;
  onclose: ((event: CloseEvent) => void) | null;
  onerror: ((event: Event) => void) | null;
  close(): void;
}

/** WebSocket.CONNECTING, as a literal so this stays importable outside a browser. */
const CONNECTING = 0;

/**
 * Close a socket without console spam: closing while CONNECTING logs
 * "WebSocket is closed before the connection is established"
 * (StrictMode remount, panel unmount, endpoint switch, sign-out during
 * handshake), so a connecting socket is silenced and closed the moment
 * it opens. If the handshake fails instead, every handler is already
 * detached and the socket dies on its own — nothing reconnects from
 * here. OPEN/CLOSING sockets close immediately, handlers detached so a
 * late frame/close cannot touch an unmounted owner.
 */
export function closeSocketQuietly(socket: ClosableSocket | null): void {
  if (!socket) return;
  socket.onmessage = null;
  socket.onclose = null;
  socket.onerror = null;
  if (socket.readyState === CONNECTING) {
    socket.onopen = () => socket.close();
  } else {
    socket.onopen = null;
    socket.close();
  }
}
