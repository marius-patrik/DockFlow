import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { client, methods, type RequestPermissionResponse } from '@agentclientprotocol/sdk';
import { remoteRead } from '../hosts/remote-read';
import { remoteWrite } from '../hosts/remote-write';
import { readBodyWithCap } from '../read-body-with-cap';
import { MAX_READ_BYTES, MAX_WRITE_BYTES, PERMISSION_TIMEOUT_MS } from './acp-constants';
import type { AcpSession } from './acp-types';
import { createLocalTerminal } from './create-local-terminal';
import { createRemoteTerminal } from './create-remote-terminal';
import { emitAcpEvent } from './emit-acp-event';
import { remoteRel } from './remote-rel';
import { resolveAgentPath } from './resolve-agent-path';
import { sliceLines } from './slice-lines';

/** Client capabilities offered to the agent: session updates/permissions, fs, terminal. */
export function buildAcpClientApp(session: AcpSession) {
  return client({ name: 'dockflow' })
    .onNotification(methods.client.session.update, ({ params }) => {
      emitAcpEvent(session, { type: 'update', update: params.update });
    })
    .onRequest(methods.client.session.requestPermission, ({ params }) => {
      return new Promise<RequestPermissionResponse>((resolve) => {
        const requestId = randomUUID();
        const timer = setTimeout(() => {
          session.permissions.delete(requestId);
          resolve({ outcome: { outcome: 'cancelled' } });
        }, PERMISSION_TIMEOUT_MS);
        session.permissions.set(requestId, { request: params, resolve, timer });
        emitAcpEvent(session, { type: 'permission', requestId, request: params });
      });
    })
    .onRequest(methods.client.fs.readTextFile, async ({ params }) => {
      if (session.host) {
        const rel = remoteRel(session, params.path);
        const { content } = await remoteRead({ ...session.host, defaultPath: session.root }, rel);
        return { content: sliceLines(content, params.line, params.limit) };
      }
      const abs = await resolveAgentPath(params.path, false);
      // Stat first, then stream with cap: the 1 MB limit is enforced
      // before/while reading, never after loading the whole file.
      const info = await stat(abs);
      if (info.size > MAX_READ_BYTES) throw new Error('File is larger than 1 MB');
      const bytes = await readBodyWithCap(
        Readable.toWeb(createReadStream(abs)) as unknown as ReadableStream<Uint8Array>,
        MAX_READ_BYTES,
      );
      let content = Buffer.from(bytes).toString('utf8');
      if (params.line != null || params.limit != null) {
        const lines = content.split('\n');
        const start = Math.max(0, (params.line ?? 1) - 1);
        const end = params.limit != null ? start + params.limit : undefined;
        content = lines.slice(start, end).join('\n');
      }
      return { content };
    })
    .onRequest(methods.client.fs.writeTextFile, async ({ params }) => {
      if (Buffer.byteLength(params.content, 'utf8') > MAX_WRITE_BYTES) {
        throw new Error('Content is larger than 2 MB');
      }
      if (session.host) {
        await remoteWrite(
          { ...session.host, defaultPath: session.root },
          remoteRel(session, params.path),
          params.content,
        );
        return {};
      }
      const abs = await resolveAgentPath(params.path, true);
      await mkdir(path.dirname(abs), { recursive: true });
      await writeFile(abs, params.content, 'utf8');
      return {};
    })
    .onRequest(methods.client.terminal.create, async ({ params }) => {
      if (session.host) return createRemoteTerminal(session, params);
      return createLocalTerminal(session, params);
    })
    .onRequest(methods.client.terminal.output, ({ params }) => {
      const terminal = session.terminals.get(params.terminalId);
      if (!terminal) throw new Error(`Unknown terminal: ${params.terminalId}`);
      return {
        output: Buffer.concat(terminal.outputChunks, terminal.outputBytes).toString('utf8'),
        truncated: terminal.truncated,
        exitStatus: terminal.exited,
      };
    })
    .onRequest(methods.client.terminal.waitForExit, async ({ params }) => {
      const terminal = session.terminals.get(params.terminalId);
      if (!terminal) throw new Error(`Unknown terminal: ${params.terminalId}`);
      return terminal.exit;
    })
    .onRequest(methods.client.terminal.kill, ({ params }) => {
      const terminal = session.terminals.get(params.terminalId);
      if (!terminal) throw new Error(`Unknown terminal: ${params.terminalId}`);
      try {
        terminal.proc.kill();
      } catch {
        // Already gone.
      }
      return {};
    })
    .onRequest(methods.client.terminal.release, ({ params }) => {
      const terminal = session.terminals.get(params.terminalId);
      if (terminal) {
        clearTimeout(terminal.timer);
        try {
          terminal.proc.kill();
        } catch {
          // Already gone.
        }
        session.terminals.delete(params.terminalId);
      }
      return {};
    });
}
