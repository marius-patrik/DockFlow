import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Diagnostic, InitializeResult } from 'vscode-languageserver-protocol';
import { type HostInfo, LOCAL_HOST } from '../../lib/host-types';
import { serverAppVersion } from '../app-version';
import { assertWorkspacePathAllowed, isEnvFile } from '../workspace-path';
import { LspConnection } from './connection';
import { documentKey, fileUriToPath, pathToFileUri, relativeToRoot } from './file-uri';
import { languageIdForPath } from './language-id-for-path';
import type { LanguageServerDefinition } from './registry';
import {
  remoteCreateDocument,
  remoteDeleteDocument,
  remoteDocumentMtimes,
  remoteReadDocument,
  remoteRenameDocument,
  remoteWriteDocument,
} from './remote-documents';
import { probeRemoteServer } from './resolve-remote-server';
import { type ResolvedServerCommand, resolveServerCommand } from './resolve-server-command';
import { spawnLanguageServer } from './spawn-server';
import {
  compareEditsDescending,
  type WorkspaceEditLike,
  workspaceEditOperations,
} from './workspace-edit';

export interface OpenDocument {
  /** Canonical file:// URI (real case). */
  uri: string;
  relPath: string;
  languageId: string;
  version: number;
  text: string;
  /** Editor connections + agent leases holding this document open. */
  owners: Set<string>;
}

export interface EditorSink {
  send(message: unknown): void;
}

const IDLE_SHUTDOWN_MS = 10 * 60 * 1000;
const STDERR_RING_LINES = 200;

/**
 * One language-server process per (user, workspace root, server).
 * The host performs initialize once; editor connections and agent
 * calls share the process, the document registry and the diagnostics
 * cache, so both always see the same buffers (docs/plans/lsp.md).
 */
export class LspSession {
  readonly key: string;
  state: 'starting' | 'running' | 'stopped' | 'failed' = 'starting';
  resolved: ResolvedServerCommand | null = null;
  initializeResult: InitializeResult | null = null;
  stderrLines: string[] = [];
  lastError: string | null = null;

  private proc: ReturnType<typeof Bun.spawn> | null = null;
  private connection: LspConnection | null = null;
  private ready: Promise<void> | null = null;
  private documents = new Map<string, OpenDocument>();
  private diagnostics = new Map<string, Diagnostic[]>();
  private diagnosticResultIds = new Map<string, string>();
  private editors = new Set<EditorSink>();
  private editorRequestCounter = 0;
  private pendingEditorRequests = new Map<
    string,
    { resolve: (value: unknown) => void; reject: (error: Error) => void }
  >();
  private idleTimer: ReturnType<typeof setTimeout> | undefined;
  private watchedTimer: ReturnType<typeof setInterval> | undefined;
  private watchedMtimes = new Map<string, number | null>();
  private lastUsedAt = Date.now();

  constructor(
    readonly userId: string,
    readonly workspaceRoot: string,
    readonly definition: LanguageServerDefinition,
    readonly host: HostInfo = LOCAL_HOST,
  ) {
    this.key = `${userId}\n${host.id}\n${workspaceRoot}\n${definition.id}`;
  }

  get remote(): boolean {
    return this.host.kind === 'ssh';
  }

  get running(): boolean {
    return this.state === 'running';
  }

  get openDocumentCount(): number {
    return this.documents.size;
  }

  diagnosticsTotals(): { errors: number; warnings: number; files: number } {
    let errors = 0;
    let warnings = 0;
    for (const items of this.diagnostics.values()) {
      for (const item of items) {
        if (item.severity === 1) errors++;
        else if (item.severity === 2) warnings++;
      }
    }
    return { errors, warnings, files: this.diagnostics.size };
  }

  private touch(): void {
    this.lastUsedAt = Date.now();
    clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
      if (this.editors.size === 0 && Date.now() - this.lastUsedAt >= IDLE_SHUTDOWN_MS) {
        void this.stop();
      }
    }, IDLE_SHUTDOWN_MS);
  }

  /** Start the process + initialize handshake exactly once. */
  ensureStarted(): Promise<void> {
    this.touch();
    if (!this.ready) {
      this.ready = this.start().catch((error: unknown) => {
        this.state = 'failed';
        this.lastError = error instanceof Error ? error.message : String(error);
        this.ready = null;
        throw error;
      });
    }
    return this.ready;
  }

  private async start(): Promise<void> {
    let resolved: ResolvedServerCommand | null;
    if (this.remote) {
      const probe = await probeRemoteServer(this.host, this.definition);
      resolved = probe.resolved;
      if (!resolved) {
        throw new Error(`No ${this.definition.label} server on ${this.host.name}: ${probe.detail}`);
      }
    } else {
      resolved = resolveServerCommand(this.definition, this.workspaceRoot);
      if (!resolved) throw new Error(`No ${this.definition.label} server available`);
    }
    this.resolved = resolved;
    const proc = spawnLanguageServer(this.host, this.workspaceRoot, resolved.command);
    this.proc = proc;
    const connection = new LspConnection(
      (chunk) => {
        const stdin = proc.stdin as unknown as {
          write: (data: Uint8Array) => void;
          flush: () => Promise<void>;
        };
        stdin.write(chunk);
        void stdin.flush();
      },
      (method, params) => this.onServerNotification(method, params),
      (method, params) => this.onServerRequest(method, params),
    );
    this.connection = connection;
    void this.pumpStdout(proc, connection);
    void this.pumpStderr(proc);
    void proc.exited.then((code) => {
      if (this.state !== 'stopped') {
        this.state = 'failed';
        this.lastError = `${this.definition.label} server exited (${code})`;
      }
      connection.close(new Error(this.lastError ?? 'Language server exited'));
      this.ready = null;
    });

    const rootUri = pathToFileUri(this.workspaceRoot);
    this.initializeResult = await connection.request<InitializeResult>('initialize', {
      processId: this.remote ? null : process.pid,
      clientInfo: { name: 'Dockflow', version: serverAppVersion() },
      locale: 'en',
      rootPath: this.workspaceRoot,
      rootUri,
      workspaceFolders: [{ uri: rootUri, name: path.posix.basename(this.workspaceRoot) }],
      capabilities: clientCapabilities(),
      initializationOptions: this.definition.initializationOptions ?? {},
    });
    connection.notify('initialized', {});
    this.state = 'running';
    this.startWatchedPolling();
  }

  private async pumpStdout(
    proc: ReturnType<typeof Bun.spawn>,
    connection: LspConnection,
  ): Promise<void> {
    const stdout = proc.stdout as ReadableStream<Uint8Array> | undefined;
    if (!stdout) return;
    const reader = stdout.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      if (value) connection.feed(value);
    }
  }

  private async pumpStderr(proc: ReturnType<typeof Bun.spawn>): Promise<void> {
    const stderr = proc.stderr as ReadableStream<Uint8Array> | undefined;
    if (!stderr) return;
    const reader = stderr.getReader();
    const decoder = new TextDecoder();
    let partial = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      partial += decoder.decode(value, { stream: true });
      const lines = partial.split('\n');
      partial = lines.pop() ?? '';
      for (const line of lines) {
        if (line.trim()) this.stderrLines.push(line);
      }
      if (this.stderrLines.length > STDERR_RING_LINES) {
        this.stderrLines.splice(0, this.stderrLines.length - STDERR_RING_LINES);
      }
    }
  }

  async stop(): Promise<void> {
    clearTimeout(this.idleTimer);
    clearInterval(this.watchedTimer);
    if (this.state === 'stopped') return;
    this.state = 'stopped';
    try {
      await Promise.race([this.connection?.request('shutdown'), Bun.sleep(2000)]);
      this.connection?.notify('exit');
    } catch {
      // Process may already be gone; kill below is authoritative.
    }
    this.proc?.kill();
    this.connection?.close(new Error('Language server stopped'));
    this.ready = null;
    this.documents.clear();
    this.diagnostics.clear();
  }

  // ---- server -> client -------------------------------------------------

  private onServerNotification(method: string, params: unknown): void {
    if (method === 'textDocument/publishDiagnostics') {
      const p = params as { uri: string; diagnostics: Diagnostic[] };
      const doc = this.documents.get(documentKey(p.uri));
      const uri = doc?.uri ?? p.uri;
      this.diagnostics.set(documentKey(uri), p.diagnostics ?? []);
      this.broadcast({ jsonrpc: '2.0', method, params: { ...p, uri } });
      return;
    }
    if (method === 'workspace/diagnostic/refresh') {
      void this.refreshAllDiagnostics();
      this.broadcast({ jsonrpc: '2.0', method, params });
      return;
    }
    // Progress / log / showMessage notifications go to attached editors.
    this.broadcast({ jsonrpc: '2.0', method, params });
  }

  private async onServerRequest(method: string, params: unknown): Promise<unknown> {
    switch (method) {
      case 'workspace/configuration': {
        const items = (params as { items?: unknown[] | undefined })?.items ?? [];
        return items.map(() => ({}));
      }
      case 'workspace/applyEdit':
        return this.applyWorkspaceEdit(params as { edit?: WorkspaceEditLike | undefined });
      case 'client/registerCapability':
      case 'client/unregisterCapability':
      case 'window/workDoneProgress/create':
        this.broadcast({ jsonrpc: '2.0', id: `dockflow-${method}`, method, params });
        return null;
      case 'workspace/workspaceFolders':
        return [
          { uri: pathToFileUri(this.workspaceRoot), name: path.posix.basename(this.workspaceRoot) },
        ];
      default:
        throw new Error(`Unsupported server request: ${method}`);
    }
  }

  private broadcast(message: unknown): void {
    for (const editor of this.editors) {
      try {
        editor.send(message);
      } catch {
        this.editors.delete(editor);
      }
    }
  }

  // ---- documents --------------------------------------------------------

  /**
   * Canonical URI + relative path for a client-supplied URI, or null
   * when the document is outside this workspace, an env file, or a
   * language this server does not serve. Monaco syncs every model;
   * the host forwards only documents the server owns.
   */
  private classifyUri(
    uri: string,
    languageId?: string,
  ): { uri: string; relPath: string; languageId: string } | null {
    const abs = fileUriToPath(uri);
    if (!abs) return null;
    const relPath = relativeToRoot(this.workspaceRoot, abs);
    if (!relPath || isEnvFile(relPath)) return null;
    const lang = languageId || languageIdForPath(relPath);
    if (!this.definition.languages.includes(lang)) return null;
    // Real-case path: an already-open document wins; otherwise rebuild
    // from the workspace root + relative path as supplied.
    const existing = this.documents.get(documentKey(uri));
    return { uri: existing?.uri ?? pathToFileUri(abs), relPath, languageId: lang };
  }

  /** Open (or adopt) a document for an owner; editor buffer is truth. */
  async openDocument(
    uri: string,
    languageId: string,
    version: number,
    text: string,
    owner: string,
  ): Promise<OpenDocument | null> {
    const classified = this.classifyUri(uri, languageId);
    if (!classified) return null;
    await this.ensureStarted();
    const key = documentKey(classified.uri);
    const existing = this.documents.get(key);
    if (existing) {
      existing.owners.add(owner);
      if (existing.text !== text) {
        existing.text = text;
        existing.version = version;
        this.connection?.notify('textDocument/didChange', {
          textDocument: { uri: existing.uri, version },
          contentChanges: [{ text }],
        });
        void this.refreshDiagnostics(existing);
      }
      return existing;
    }
    const doc: OpenDocument = {
      uri: classified.uri,
      relPath: classified.relPath,
      languageId: classified.languageId,
      version,
      text,
      owners: new Set([owner]),
    };
    this.documents.set(key, doc);
    this.connection?.notify('textDocument/didOpen', {
      textDocument: { uri: doc.uri, languageId: doc.languageId, version, text },
    });
    void this.refreshDiagnostics(doc);
    return doc;
  }

  /** Agent lease: open from editor buffer when present, else disk. */
  async openDocumentFromDisk(relPath: string, owner: string): Promise<OpenDocument> {
    const abs = path.posix.join(this.workspaceRoot, relPath);
    if (!this.remote) await assertWorkspacePathAllowed(abs, { root: this.workspaceRoot });
    const uri = pathToFileUri(abs);
    const existing = this.documents.get(documentKey(uri));
    if (existing) {
      existing.owners.add(owner);
      await this.ensureStarted();
      return existing;
    }
    const text = this.remote
      ? await remoteReadDocument(this.host, relPath)
      : await readFile(abs, 'utf8');
    const doc = await this.openDocument(uri, languageIdForPath(relPath), 1, text, owner);
    if (!doc) throw new Error(`No language server for ${relPath}`);
    return doc;
  }

  changeDocument(uri: string, version: number, changes: unknown[], owner: string): void {
    const doc = this.documents.get(documentKey(uri));
    if (!doc) {
      // Monaco lowercases didOpen URIs; a change for an unknown doc is
      // a model this server does not own (filtered at open).
      return;
    }
    doc.owners.add(owner);
    doc.version = version;
    // Apply to the registry copy: full-text change wins, ranged edits
    // are applied in order so agent reads see the editor buffer.
    for (const change of changes as TextChangeLike[]) {
      doc.text = applyTextChange(doc.text, change);
    }
    this.connection?.notify('textDocument/didChange', {
      textDocument: { uri: doc.uri, version },
      contentChanges: changes,
    });
    void this.refreshDiagnostics(doc);
  }

  closeDocument(uri: string, owner: string): void {
    const key = documentKey(uri);
    const doc = this.documents.get(key);
    if (!doc) return;
    doc.owners.delete(owner);
    if (doc.owners.size > 0) return;
    this.documents.delete(key);
    this.diagnostics.delete(key);
    this.connection?.notify('textDocument/didClose', { textDocument: { uri: doc.uri } });
  }

  documentFor(uri: string): OpenDocument | null {
    return this.documents.get(documentKey(uri)) ?? null;
  }

  // ---- diagnostics ------------------------------------------------------

  /** Pull diagnostics for one document (servers that only pull). */
  async refreshDiagnostics(doc: OpenDocument): Promise<Diagnostic[]> {
    if (!this.connection || !this.running) return this.diagnostics.get(documentKey(doc.uri)) ?? [];
    const provider = this.initializeResult?.capabilities.diagnosticProvider;
    if (!provider) {
      // Push-only server: wait for its publishDiagnostics for this
      // document (an empty publish still creates the cache entry).
      const key = documentKey(doc.uri);
      const deadline = Date.now() + 5000;
      while (!this.diagnostics.has(key) && Date.now() < deadline) {
        await Bun.sleep(50);
      }
      return this.diagnostics.get(key) ?? [];
    }
    try {
      const report = await this.connection.request<{
        kind: string;
        resultId?: string;
        items?: Diagnostic[] | undefined;
        relatedDocuments?: Record<string, { kind: string; items?: Diagnostic[] | undefined }>;
      }>('textDocument/diagnostic', {
        textDocument: { uri: doc.uri },
        identifier: provider.identifier,
        previousResultId: this.diagnosticResultIds.get(documentKey(doc.uri)),
      });
      if (report.kind === 'full') {
        this.diagnostics.set(documentKey(doc.uri), report.items ?? []);
        this.broadcast({
          jsonrpc: '2.0',
          method: 'textDocument/publishDiagnostics',
          params: { uri: doc.uri, diagnostics: report.items ?? [] },
        });
      }
      if (report.resultId) this.diagnosticResultIds.set(documentKey(doc.uri), report.resultId);
      for (const [uri, related] of Object.entries(report.relatedDocuments ?? {})) {
        if (related.kind === 'full') {
          this.diagnostics.set(documentKey(uri), related.items ?? []);
        }
      }
    } catch {
      // Pull failure keeps the last known diagnostics; editor pull
      // provider surfaces its own error.
    }
    return this.diagnostics.get(documentKey(doc.uri)) ?? [];
  }

  private async refreshAllDiagnostics(): Promise<void> {
    for (const doc of this.documents.values()) {
      await this.refreshDiagnostics(doc);
    }
  }

  /**
   * Watched-files polling for SSH sessions (slice 4): open documents
   * plus root config files, mtime-compared every 5s while running.
   * Changes notify the server and refresh diagnostics; the editor
   * buffer stays truth for open documents.
   */
  private startWatchedPolling(): void {
    if (!this.remote || this.watchedTimer) return;
    this.watchedTimer = setInterval(() => {
      if (!this.running) return;
      void this.pollWatchedFiles().catch(() => undefined);
    }, 5000);
  }

  private async pollWatchedFiles(): Promise<void> {
    const rels = [
      ...new Set([
        ...[...this.documents.values()].map((doc) => doc.relPath),
        'tsconfig.json',
        'jsconfig.json',
        'package.json',
      ]),
    ];
    const mtimes = await remoteDocumentMtimes(this.host, rels);
    const changes: { uri: string; type: number }[] = [];
    for (const [rel, mtime] of mtimes) {
      const previous = this.watchedMtimes.get(rel);
      if (previous !== undefined && previous !== mtime) {
        changes.push({
          uri: pathToFileUri(path.posix.join(this.workspaceRoot, rel)),
          type: mtime === null ? 3 : previous === null ? 1 : 2,
        });
      }
      this.watchedMtimes.set(rel, mtime);
    }
    if (changes.length > 0) {
      this.connection?.notify('workspace/didChangeWatchedFiles', { changes });
      void this.refreshAllDiagnostics();
    }
  }

  /** Diagnostics for one relPath (fresh pull), or the whole cache. */
  async diagnosticsFor(relPath?: string): Promise<{ uri: string; items: Diagnostic[] }[]> {
    if (relPath) {
      const doc = await this.openDocumentFromDisk(relPath, 'agent');
      const items = await this.refreshDiagnostics(doc);
      return [{ uri: doc.uri, items }];
    }
    await this.refreshAllDiagnostics();
    return [...this.diagnostics.entries()].map(([key, items]) => ({
      uri: this.documents.get(key)?.uri ?? key,
      items,
    }));
  }

  // ---- requests ---------------------------------------------------------

  /** Forward a request, canonicalising document URIs inside params. */
  async request<T = unknown>(method: string, params: unknown): Promise<T> {
    await this.ensureStarted();
    if (!this.connection) throw new Error('Language server not running');
    return this.connection.request<T>(method, this.canonicaliseParams(params));
  }

  private canonicaliseParams(params: unknown): unknown {
    if (!params || typeof params !== 'object') return params;
    const record = params as Record<string, unknown>;
    const textDocument = record.textDocument as { uri?: string } | undefined;
    if (textDocument?.uri) {
      const doc = this.documents.get(documentKey(textDocument.uri));
      if (doc) return { ...record, textDocument: { ...textDocument, uri: doc.uri } };
    }
    return params;
  }

  /** Position-based request for an agent tool (path + 0-based position). */
  async positionRequest<T = unknown>(
    method: string,
    relPath: string,
    line: number,
    character: number,
    extra: Record<string, unknown> = {},
  ): Promise<T> {
    const doc = await this.openDocumentFromDisk(relPath, 'agent');
    return this.request<T>(method, {
      textDocument: { uri: doc.uri },
      position: { line, character },
      ...extra,
    });
  }

  // ---- applyEdit broker ---------------------------------------------------

  /**
   * workspace/applyEdit broker (slice 2): `changes` and
   * `documentChanges` (text edits + create/rename/delete). Documents
   * open in an editor edit through that editor (Monaco model, undoable,
   * dirty dot; didChange syncs the registry); closed files edit on
   * disk. Every path is workspace-checked before anything applies.
   */
  async applyWorkspaceEdit(params: {
    edit?: WorkspaceEditLike | undefined;
    label?: string | undefined;
  }): Promise<{ applied: boolean; failureReason?: string }> {
    const operations = workspaceEditOperations(params.edit);
    if (this.remote) return this.applyWorkspaceEditRemote(operations, params);
    // Validate every path first so a refused edit applies nothing.
    for (const operation of operations) {
      const uris =
        operation.kind === 'rename' ? [operation.oldUri, operation.newUri] : [operation.uri];
      for (const uri of uris) {
        const abs = fileUriToPath(uri);
        if (!abs) return { applied: false, failureReason: `Unsupported URI ${uri}` };
        const relPath = relativeToRoot(this.workspaceRoot, abs);
        if (!relPath || isEnvFile(relPath)) {
          return { applied: false, failureReason: `Refused path ${relPath ?? uri}` };
        }
        await assertWorkspacePathAllowed(abs, { root: this.workspaceRoot });
      }
    }
    const watched: { uri: string; type: number }[] = [];
    for (const operation of operations) {
      if (operation.kind === 'edit') {
        const failure = await this.applyTextEdits(operation.uri, operation.edits, params);
        if (failure) return { applied: false, failureReason: failure };
      } else if (operation.kind === 'create') {
        const abs = fileUriToPath(operation.uri) as string;
        const exists = await stat(abs).then(
          () => true,
          () => false,
        );
        if (exists && !operation.overwrite) {
          if (operation.ignoreIfExists) continue;
          return { applied: false, failureReason: `File exists: ${operation.uri}` };
        }
        await mkdir(path.dirname(abs), { recursive: true });
        await writeFile(abs, '', 'utf8');
        watched.push({ uri: operation.uri, type: 1 });
      } else if (operation.kind === 'rename') {
        const oldAbs = fileUriToPath(operation.oldUri) as string;
        const newAbs = fileUriToPath(operation.newUri) as string;
        const exists = await stat(newAbs).then(
          () => true,
          () => false,
        );
        if (exists && !operation.overwrite) {
          if (operation.ignoreIfExists) continue;
          return { applied: false, failureReason: `File exists: ${operation.newUri}` };
        }
        await mkdir(path.dirname(newAbs), { recursive: true });
        await rename(oldAbs, newAbs);
        const open = this.documents.get(documentKey(operation.oldUri));
        if (open) {
          this.documents.delete(documentKey(operation.oldUri));
          open.uri = operation.newUri;
          open.relPath = relativeToRoot(this.workspaceRoot, newAbs) ?? open.relPath;
          this.documents.set(documentKey(operation.newUri), open);
          this.connection?.notify('textDocument/didClose', {
            textDocument: { uri: operation.oldUri },
          });
          this.connection?.notify('textDocument/didOpen', {
            textDocument: {
              uri: open.uri,
              languageId: open.languageId,
              version: open.version,
              text: open.text,
            },
          });
        }
        watched.push({ uri: operation.oldUri, type: 3 }, { uri: operation.newUri, type: 1 });
      } else {
        const abs = fileUriToPath(operation.uri) as string;
        await rm(abs, {
          recursive: operation.recursive ?? false,
          force: operation.ignoreIfNotExists ?? false,
        });
        const open = this.documents.get(documentKey(operation.uri));
        if (open) this.closeDocument(open.uri, [...open.owners][0] ?? 'agent');
        watched.push({ uri: operation.uri, type: 3 });
      }
    }
    if (watched.length > 0) {
      this.connection?.notify('workspace/didChangeWatchedFiles', { changes: watched });
    }
    return { applied: true };
  }

  private relForUri(uri: string): string | null {
    const abs = fileUriToPath(uri);
    if (!abs) return null;
    const rel = relativeToRoot(this.workspaceRoot, abs);
    return rel && !isEnvFile(rel) ? rel : null;
  }

  /** applyEdit broker on an SSH host: closed files edit remotely. */
  private async applyWorkspaceEditRemote(
    operations: ReturnType<typeof workspaceEditOperations>,
    params: { edit?: WorkspaceEditLike | undefined; label?: string | undefined },
  ): Promise<{ applied: boolean; failureReason?: string }> {
    for (const operation of operations) {
      const uris =
        operation.kind === 'rename' ? [operation.oldUri, operation.newUri] : [operation.uri];
      for (const uri of uris) {
        if (!this.relForUri(uri)) return { applied: false, failureReason: `Refused path ${uri}` };
      }
    }
    const watched: { uri: string; type: number }[] = [];
    try {
      for (const operation of operations) {
        if (operation.kind === 'edit') {
          const failure = await this.applyTextEdits(operation.uri, operation.edits, params);
          if (failure) return { applied: false, failureReason: failure };
        } else if (operation.kind === 'create') {
          const rel = this.relForUri(operation.uri) as string;
          const result = await remoteCreateDocument(
            this.host,
            rel,
            operation.overwrite ?? false,
            operation.ignoreIfExists ?? false,
          );
          if (result === 'exists' && !operation.ignoreIfExists && !operation.overwrite) {
            return { applied: false, failureReason: `File exists: ${operation.uri}` };
          }
          watched.push({ uri: operation.uri, type: 1 });
        } else if (operation.kind === 'rename') {
          const result = await remoteRenameDocument(
            this.host,
            this.relForUri(operation.oldUri) as string,
            this.relForUri(operation.newUri) as string,
            operation.overwrite ?? false,
            operation.ignoreIfExists ?? false,
          );
          if (result === 'exists' && !operation.ignoreIfExists && !operation.overwrite) {
            return { applied: false, failureReason: `File exists: ${operation.newUri}` };
          }
          const open = this.documents.get(documentKey(operation.oldUri));
          if (open && result === 'renamed') {
            this.documents.delete(documentKey(operation.oldUri));
            open.uri = operation.newUri;
            open.relPath = this.relForUri(operation.newUri) ?? open.relPath;
            this.documents.set(documentKey(operation.newUri), open);
            this.connection?.notify('textDocument/didClose', {
              textDocument: { uri: operation.oldUri },
            });
            this.connection?.notify('textDocument/didOpen', {
              textDocument: {
                uri: open.uri,
                languageId: open.languageId,
                version: open.version,
                text: open.text,
              },
            });
          }
          watched.push({ uri: operation.oldUri, type: 3 }, { uri: operation.newUri, type: 1 });
        } else {
          await remoteDeleteDocument(
            this.host,
            this.relForUri(operation.uri) as string,
            operation.recursive ?? false,
            operation.ignoreIfNotExists ?? false,
          );
          const open = this.documents.get(documentKey(operation.uri));
          if (open) this.closeDocument(open.uri, [...open.owners][0] ?? 'agent');
          watched.push({ uri: operation.uri, type: 3 });
        }
      }
    } catch (error) {
      return {
        applied: false,
        failureReason: error instanceof Error ? error.message : String(error),
      };
    }
    if (watched.length > 0) {
      this.connection?.notify('workspace/didChangeWatchedFiles', { changes: watched });
    }
    return { applied: true };
  }

  private async applyTextEdits(
    uri: string,
    edits: { range: NonNullable<TextChangeLike['range']>; newText: string }[],
    params: { edit?: WorkspaceEditLike | undefined; label?: string | undefined },
  ): Promise<string | null> {
    const abs = fileUriToPath(uri) as string;
    const open = this.documents.get(documentKey(uri));
    const editorOpen = open && [...open.owners].some((owner) => owner.startsWith('editor:'));
    if (editorOpen && this.editors.size > 0) {
      // One editor applies the whole edit (undoable in Monaco); its
      // didChange syncs the registry. Failure applies nothing here.
      const result = (await this.requestEditor('workspace/applyEdit', {
        label: params.label,
        edit: { changes: { [open.uri]: edits } },
      }).catch((error: unknown) => ({
        applied: false,
        failureReason: error instanceof Error ? error.message : String(error),
      }))) as { applied?: boolean; failureReason?: string } | null;
      if (!result?.applied) return result?.failureReason ?? 'Editor refused the edit';
      return null;
    }
    let text =
      open?.text ??
      (this.remote
        ? await remoteReadDocument(this.host, this.relForUri(uri) as string)
        : await readFile(abs, 'utf8'));
    for (const edit of [...edits].sort(compareEditsDescending)) {
      text = applyTextChange(text, { range: edit.range, text: edit.newText });
    }
    if (this.remote) {
      await remoteWriteDocument(this.host, this.relForUri(uri) as string, text);
    } else {
      await writeFile(abs, text, 'utf8');
    }
    if (open) {
      open.text = text;
      open.version += 1;
      this.connection?.notify('textDocument/didChange', {
        textDocument: { uri: open.uri, version: open.version },
        contentChanges: [{ text }],
      });
      void this.refreshDiagnostics(open);
    }
    return null;
  }

  /** Server->editor request (applyEdit); resolved by the WS layer. */
  private requestEditor(method: string, params: unknown): Promise<unknown> {
    const editor = [...this.editors][0];
    if (!editor) return Promise.reject(new Error('No editor attached'));
    const id = `dockflow-editor-${++this.editorRequestCounter}`;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingEditorRequests.delete(id);
        reject(new Error(`Editor did not answer ${method}`));
      }, 10_000);
      this.pendingEditorRequests.set(id, {
        resolve: (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      });
      editor.send({ jsonrpc: '2.0', id, method, params });
    });
  }

  /** WS layer forwards editor responses (id, no method) here. */
  handleEditorResponse(message: {
    id?: unknown | undefined;
    result?: unknown | undefined;
    error?: { message?: string } | undefined;
  }): boolean {
    if (typeof message.id !== 'string') return false;
    const pending = this.pendingEditorRequests.get(message.id);
    if (!pending) return false;
    this.pendingEditorRequests.delete(message.id);
    if (message.error) pending.reject(new Error(message.error.message ?? 'Editor request failed'));
    else pending.resolve(message.result ?? null);
    return true;
  }

  /** Diagnostics cached for one document (code-action context). */
  cachedDiagnostics(uri: string): Diagnostic[] {
    return this.diagnostics.get(documentKey(uri)) ?? [];
  }

  // ---- editor attach ------------------------------------------------------

  attachEditor(sink: EditorSink): void {
    this.editors.add(sink);
    this.touch();
  }

  detachEditor(sink: EditorSink, owner: string): void {
    this.editors.delete(sink);
    for (const doc of [...this.documents.values()]) {
      this.closeDocument(doc.uri, owner);
    }
    this.touch();
  }
}

interface TextChangeLike {
  range?: {
    start: { line: number; character: number };
    end: { line: number; character: number };
  };
  text: string;
}

/** Apply one LSP content change to a text buffer. */
export function applyTextChange(text: string, change: TextChangeLike): string {
  if (!change.range) return change.text;
  const lines = text.split('\n');
  const offset = (pos: { line: number; character: number }) =>
    lines.slice(0, pos.line).reduce((sum, line) => sum + line.length + 1, 0) + pos.character;
  const start = offset(change.range.start);
  const end = offset(change.range.end);
  return text.slice(0, start) + change.text + text.slice(end);
}

/** Union of editor + agent client capabilities, declared once. */
function clientCapabilities(): Record<string, unknown> {
  const dynamic = { dynamicRegistration: true };
  return {
    workspace: {
      applyEdit: true,
      workspaceEdit: { documentChanges: true, resourceOperations: ['create', 'rename', 'delete'] },
      configuration: true,
      workspaceFolders: true,
      symbol: { ...dynamic, symbolKind: { valueSet: range(1, 26) } },
      executeCommand: dynamic,
      didChangeConfiguration: dynamic,
      didChangeWatchedFiles: dynamic,
      diagnostics: { refreshSupport: true },
      semanticTokens: { refreshSupport: true },
      codeLens: { refreshSupport: true },
      inlayHint: { refreshSupport: true },
    },
    textDocument: {
      synchronization: { ...dynamic, willSave: false, didSave: true },
      completion: {
        ...dynamic,
        completionItem: {
          snippetSupport: true,
          commitCharactersSupport: true,
          documentationFormat: ['markdown', 'plaintext'],
          deprecatedSupport: true,
          preselectSupport: true,
          labelDetailsSupport: true,
          resolveSupport: { properties: ['documentation', 'detail', 'additionalTextEdits'] },
        },
        contextSupport: true,
      },
      hover: { ...dynamic, contentFormat: ['markdown', 'plaintext'] },
      signatureHelp: {
        ...dynamic,
        signatureInformation: {
          documentationFormat: ['markdown', 'plaintext'],
          parameterInformation: { labelOffsetSupport: true },
          activeParameterSupport: true,
        },
        contextSupport: true,
      },
      references: dynamic,
      documentHighlight: dynamic,
      documentSymbol: {
        ...dynamic,
        symbolKind: { valueSet: range(1, 26) },
        hierarchicalDocumentSymbolSupport: true,
      },
      formatting: dynamic,
      rangeFormatting: dynamic,
      onTypeFormatting: dynamic,
      declaration: { ...dynamic, linkSupport: true },
      definition: { ...dynamic, linkSupport: true },
      typeDefinition: { ...dynamic, linkSupport: true },
      implementation: { ...dynamic, linkSupport: true },
      codeAction: {
        ...dynamic,
        codeActionLiteralSupport: {
          codeActionKind: {
            valueSet: [
              '',
              'quickfix',
              'refactor',
              'refactor.extract',
              'refactor.inline',
              'refactor.rewrite',
              'source',
              'source.organizeImports',
              'source.fixAll',
            ],
          },
        },
        isPreferredSupport: true,
        disabledSupport: true,
        dataSupport: true,
        resolveSupport: { properties: ['edit', 'command'] },
        honorsChangeAnnotations: true,
      },
      codeLens: dynamic,
      documentLink: { ...dynamic, tooltipSupport: true },
      colorProvider: dynamic,
      rename: { ...dynamic, prepareSupport: true, honorsChangeAnnotations: true },
      publishDiagnostics: {
        relatedInformation: true,
        versionSupport: true,
        codeDescriptionSupport: true,
        dataSupport: true,
        tagSupport: { valueSet: [1, 2] },
      },
      diagnostic: { ...dynamic, relatedDocumentSupport: true },
      foldingRange: { ...dynamic, rangeLimit: 5000, lineFoldingOnly: true },
      selectionRange: dynamic,
      prepareCallHierarchy: dynamic,
      semanticTokens: {
        ...dynamic,
        requests: { range: true, full: { delta: true } },
        tokenTypes: [],
        tokenModifiers: [],
        formats: ['relative'],
        overlappingTokenSupport: false,
        multilineTokenSupport: false,
        serverCancelSupport: true,
        augmentsSyntaxTokens: true,
      },
      linkedEditingRange: dynamic,
      inlayHint: dynamic,
      typeHierarchy: dynamic,
      inlineValue: dynamic,
    },
    window: {
      workDoneProgress: true,
      showMessage: { messageActionItem: { additionalPropertiesSupport: true } },
      showDocument: { support: true },
    },
    general: {
      regularExpressions: { engine: 'ECMAScript', version: 'ES2020' },
      markdown: { parser: 'marked', version: '1.1.0' },
      staleRequestSupport: { cancel: true, retryOnContentModified: [] },
      positionEncodings: ['utf-16'],
    },
  };
}

function range(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}
