import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { type HostInfo, LOCAL_HOST } from '@dockflow/client/lib/host-types';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { Diagnostic, InitializeResult } from 'vscode-languageserver-protocol';
import { serverAppVersion } from '../app-version';
import { assertWorkspacePathAllowed } from '../assert-workspace-path-allowed';
import { isEnvFile } from '../is-env-file';
import { applyTextChange } from './apply-text-change';
import { canonicaliseDocumentParams } from './canonicalise-document-params';
import { classifyDocumentUri } from './classify-document-uri';
import { compareEditsDescending } from './compare-edits-descending';
import { LspConnection } from './connection';
import { documentKey } from './document-key';
import { fileUriToPath } from './file-uri-to-path';
import { languageIdForPath } from './language-id-for-path';
import { normalizeDiagnosticResult } from './normalize-diagnostic-result';
import { pathToFileUri } from './path-to-file-uri';
import { pollWatchedFiles } from './poll-watched-files';
import { probeRemoteServer } from './probe-remote-server';
import { pumpLspStderr } from './pump-lsp-stderr';
import { pumpLspStdout } from './pump-lsp-stdout';
import type { LanguageServerDefinition } from './registry';
import { relativeToRoot } from './relative-to-root';
import { remoteCreateDocument } from './remote-create-document';
import { remoteDeleteDocument } from './remote-delete-document';
import { remoteReadDocument } from './remote-read-document';
import { remoteRenameDocument } from './remote-rename-document';
import { remoteWriteDocument } from './remote-write-document';
import { type ResolvedServerCommand, resolveServerCommand } from './resolve-server-command';
import { clientCapabilities } from './session-capabilities';
import type { TextChangeLike } from './session-documents';
import { spawnLanguageServer } from './spawn-language-server';
import type { WorkspaceEditLike } from './workspace-edit';
import { workspaceEditOperations } from './workspace-edit-operations';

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
// Push-only servers publish on their own schedule, and returning
// the empty cache early reads as a false "no problems". Two races:
// a cold daemon (Biome lsp-proxy) under load can take well over 5s
// to publish anything, and Biome commonly publishes an empty set
// first with the real diagnostics tens of ms behind it. So wait up
// to the deadline for a first publish, and after an empty publish
// wait for a quiet settle window before believing it is clean.
const PUSH_DIAGNOSTICS_WAIT_MS = 30_000;
const PUSH_DIAGNOSTICS_SETTLE_MS = 750;

/**
 * One language-server process per (user, workspace root, server).
 * The host performs initialize once; editor connections and agent
 * calls share the process, the document registry and the diagnostics
 * cache, so both always see the same buffers (.agents/requirements/lsp.md).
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
  private diagnosticPublishAt = new Map<string, number>();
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
        fireAndForget('stop in session', this.stop());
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
        fireAndForget('flush in session', stdin.flush());
      },
      (method, params) => this.onServerNotification(method, params),
      (method, params) => this.onServerRequest(method, params),
    );
    this.connection = connection;
    fireAndForget('pump lsp stdout in session', pumpLspStdout(proc, connection));
    fireAndForget(
      'pump lsp stderr in session',
      pumpLspStderr(proc, this.stderrLines, STDERR_RING_LINES),
    );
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
    this.diagnosticPublishAt.clear();
  }

  // ---- server -> client -------------------------------------------------

  private onServerNotification(method: string, params: unknown): void {
    if (method === 'textDocument/publishDiagnostics') {
      const p = params as { uri: string; diagnostics: Diagnostic[] };
      const doc = this.documents.get(documentKey(p.uri));
      const uri = doc?.uri ?? p.uri;
      this.diagnostics.set(documentKey(uri), p.diagnostics ?? []);
      this.diagnosticPublishAt.set(documentKey(uri), Date.now());
      this.broadcast({ jsonrpc: '2.0', method, params: { ...p, uri } });
      return;
    }
    if (method === 'workspace/diagnostic/refresh') {
      fireAndForget('refresh all diagnostics in session', this.refreshAllDiagnostics());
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

  /** Open (or adopt) a document for an owner; editor buffer is truth. */
  async openDocument(
    uri: string,
    languageId: string,
    version: number,
    text: string,
    owner: string,
  ): Promise<OpenDocument | null> {
    const classified = classifyDocumentUri(
      this.workspaceRoot,
      this.definition.languages,
      this.documents,
      uri,
      languageId,
    );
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
        fireAndForget('refresh diagnostics in session', this.refreshDiagnostics(existing));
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
    fireAndForget('refresh diagnostics in session', this.refreshDiagnostics(doc));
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
    fireAndForget('refresh diagnostics in session', this.refreshDiagnostics(doc));
  }

  closeDocument(uri: string, owner: string): void {
    const key = documentKey(uri);
    const doc = this.documents.get(key);
    if (!doc) return;
    doc.owners.delete(owner);
    if (doc.owners.size > 0) return;
    this.documents.delete(key);
    this.diagnostics.delete(key);
    this.diagnosticPublishAt.delete(key);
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
      const deadline = Date.now() + PUSH_DIAGNOSTICS_WAIT_MS;
      while (this.running && Date.now() < deadline) {
        const items = this.diagnostics.get(key);
        const publishedAt = this.diagnosticPublishAt.get(key);
        if (items && items.length > 0) break;
        if (
          items &&
          publishedAt !== undefined &&
          Date.now() - publishedAt >= PUSH_DIAGNOSTICS_SETTLE_MS
        ) {
          break;
        }
        await Bun.sleep(25);
      }
      return this.diagnostics.get(key) ?? [];
    }
    try {
      const previousResultId = this.diagnosticResultIds.get(documentKey(doc.uri));
      // Servers may answer null; normalise to an unchanged report so
      // the cache and push diagnostics keep the last known items.
      const report = normalizeDiagnosticResult(
        'textDocument/diagnostic',
        await this.connection.request('textDocument/diagnostic', {
          textDocument: { uri: doc.uri },
          identifier: provider.identifier,
          previousResultId,
        }),
        previousResultId,
      ) as {
        kind: string;
        resultId?: string;
        items?: Diagnostic[] | undefined;
        relatedDocuments?: Record<string, { kind: string; items?: Diagnostic[] | undefined }>;
      };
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
      void pollWatchedFiles({
        host: this.host,
        workspaceRoot: this.workspaceRoot,
        documentRelPaths: [...this.documents.values()].map((doc) => doc.relPath),
        watchedMtimes: this.watchedMtimes,
        notify: (method, params) => this.connection?.notify(method, params),
        refreshAllDiagnostics: () => this.refreshAllDiagnostics(),
      }).catch((error: unknown) => {
        ignoreCaughtError(
          'refresh diagnostics in session',
          error,
          'diagnostics refresh retries on the next change',
        );
      });
    }, 5000);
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
    return this.connection.request<T>(method, canonicaliseDocumentParams(this.documents, params));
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
          (error: unknown) => {
            ignoreCaughtError(
              'diagnostics for in session',
              error,
              'absent or unreadable path is the expected probe outcome',
            );
            return false;
          },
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
          (error: unknown) => {
            ignoreCaughtError(
              'diagnostics for in session',
              error,
              'absent or unreadable path is the expected probe outcome',
            );
            return false;
          },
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
      fireAndForget('refresh diagnostics in session', this.refreshDiagnostics(open));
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
