import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
/**
 * Hand-rolled LSP stdio transport: Content-Length framing + JSON-RPC
 * request/response correlation (.agents/requirements/lsp.md dependency pick:
 * framing ours, types from vscode-languageserver-protocol).
 */

export interface JsonRpcMessage {
  jsonrpc: '2.0';
  id?: number | string | undefined;
  method?: string | undefined;
  params?: unknown;
  result?: unknown | undefined;
  error?: { code: number; message: string; data?: unknown | undefined } | undefined;
}

const MAX_MESSAGE_BYTES = 64 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 60_000;

interface PendingRequest {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

export class LspConnection {
  private buffer = Buffer.alloc(0);
  private nextId = 1;
  private pending = new Map<number | string, PendingRequest>();
  private closed = false;

  constructor(
    private write: (chunk: Buffer) => void,
    private onNotification: (method: string, params: unknown) => void,
    private onServerRequest: (method: string, params: unknown) => Promise<unknown>,
  ) {}

  /** Feed raw stdout bytes from the language-server process. */
  feed(chunk: Uint8Array): void {
    this.buffer = Buffer.concat([this.buffer, Buffer.from(chunk)]);
    for (;;) {
      const headerEnd = this.buffer.indexOf('\r\n\r\n');
      if (headerEnd === -1) return;
      const header = this.buffer.subarray(0, headerEnd).toString('ascii');
      const match = /Content-Length:\s*(\d+)/i.exec(header);
      if (!match) {
        this.buffer = this.buffer.subarray(headerEnd + 4);
        continue;
      }
      const length = Number(match[1]);
      if (length > MAX_MESSAGE_BYTES) throw new Error('LSP message exceeds size cap');
      const bodyStart = headerEnd + 4;
      if (this.buffer.length < bodyStart + length) return;
      const body = this.buffer.subarray(bodyStart, bodyStart + length).toString('utf8');
      this.buffer = this.buffer.subarray(bodyStart + length);
      let message: JsonRpcMessage;
      try {
        message = JSON.parse(body) as JsonRpcMessage;
      } catch {
        continue;
      }
      fireAndForget('dispatch in connection', this.dispatch(message));
    }
  }

  private async dispatch(message: JsonRpcMessage): Promise<void> {
    if (message.method && message.id !== undefined) {
      // Server -> client request (configuration, applyEdit, ...).
      try {
        const result = await this.onServerRequest(message.method, message.params);
        this.send({ jsonrpc: '2.0', id: message.id, result: result ?? null });
      } catch (error) {
        this.send({
          jsonrpc: '2.0',
          id: message.id,
          error: {
            code: -32603,
            message: error instanceof Error ? error.message : 'Client request failed',
          },
        });
      }
      return;
    }
    if (message.method) {
      this.onNotification(message.method, message.params);
      return;
    }
    if (message.id !== undefined) {
      const pending = this.pending.get(message.id);
      if (!pending) return;
      this.pending.delete(message.id);
      clearTimeout(pending.timer);
      if (message.error) pending.reject(new Error(message.error.message));
      else pending.resolve(message.result ?? null);
    }
  }

  private send(message: JsonRpcMessage): void {
    if (this.closed) return;
    const body = Buffer.from(JSON.stringify(message), 'utf8');
    this.write(Buffer.concat([Buffer.from(`Content-Length: ${body.length}\r\n\r\n`), body]));
  }

  request<T = unknown>(method: string, params?: unknown): Promise<T> {
    if (this.closed) return Promise.reject(new Error('Language server connection closed'));
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        this.notify('$/cancelRequest', { id });
        reject(new Error(`LSP request timed out: ${method}`));
      }, REQUEST_TIMEOUT_MS);
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject, timer });
      this.send({ jsonrpc: '2.0', id, method, params });
    });
  }

  notify(method: string, params?: unknown): void {
    this.send({ jsonrpc: '2.0', method, params });
  }

  close(error = new Error('Language server exited')): void {
    this.closed = true;
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(error);
    }
    this.pending.clear();
  }
}
