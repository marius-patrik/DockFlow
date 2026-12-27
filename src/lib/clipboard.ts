import { useSyncExternalStore } from 'react';
import { toast } from '@/components/ui/toast';
import { getSettingsValues } from '@/lib/settings';

/**
 * Programmatic clipboard API + history, used app-wide instead of ad-hoc
 * `navigator.clipboard` calls.
 *
 * - writeText / writeRich / writeImage / readText / readPayload with an
 *   execCommand fallback for non-secure contexts and a toast when the
 *   browser denies permission (paste needs a user gesture / permission
 *   in some browsers; ⌘V always works because the browser delivers it).
 * - History: every copy/cut/paste in the app and every programmatic
 *   write is recorded (text, rich HTML, images, file paths) unless
 *   marked sensitive. Password fields, [data-clipboard-sensitive]
 *   subtrees and explicit `history: false` writes (keychain secrets)
 *   are NEVER recorded. Persisted in localStorage and mirrored to
 *   Postgres per account via a sync handler the shell registers
 *   (ClipboardSync in components/ClipboardManager.tsx).
 * - Context providers: panels (terminal, Monaco, database grid, file
 *   tree, browser) register cut/copy/paste/select-all behaviour for a
 *   DOM subtree; the global context menu resolves the nearest provider.
 * - Internal file clipboard for copy/cut/paste of workspace files.
 */

export type ClipboardKind = 'text' | 'html' | 'image' | 'files';

export interface ClipboardPayload {
  text?: string;
  html?: string;
  /** Image as a data: URL (history-friendly). */
  imageDataUrl?: string;
  imageBlob?: Blob;
  /** Workspace-relative file paths (internal file clipboard). */
  files?: string[];
}

export interface ClipboardHistoryItem {
  localId: string;
  serverId: number | null;
  kind: ClipboardKind;
  text: string | null;
  html: string | null;
  imageDataUrl: string | null;
  preview: string;
  source: string | null;
  pinned: boolean;
  hash: string;
  createdAt: string;
  updatedAt: string;
}

interface WriteOptions {
  /** Record in history (default true). Secrets must pass false. */
  history?: boolean;
  source?: string;
  /** Suppress the permission-denied toast. */
  quiet?: boolean;
}

const MAX_TEXT = 256 * 1024;
const MAX_IMAGE_DATA_URL = 1_500_000;
const LOCAL_KEY = 'dockflow-clipboard-history';

// --- settings ---------------------------------------------------------------

function clipboardSetting<T>(key: string, fallback: T): T {
  try {
    const value = getSettingsValues()[key];
    return (value === undefined ? fallback : value) as T;
  } catch {
    return fallback;
  }
}

export function clipboardHistorySize(): number {
  const size = clipboardSetting<number>('clipboard.historySize', 100);
  return typeof size === 'number' && size >= 0 ? Math.min(size, 1000) : 100;
}
function persistEnabled(): boolean {
  return clipboardSetting<boolean>('clipboard.persist', true) !== false;
}
function captureEnabled(): boolean {
  return clipboardSetting<boolean>('clipboard.capture', true) !== false;
}

// --- hashing / preview ------------------------------------------------------

function hashPayload(kind: ClipboardKind, text: string, html: string, image: string): string {
  const input = `${kind}\0${text}\0${html}\0${image.slice(0, 4096)}:${image.length}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `${(hash >>> 0).toString(16)}-${input.length}`;
}

function previewFor(kind: ClipboardKind, payload: ClipboardPayload): string {
  if (kind === 'image') return 'Image';
  if (kind === 'files') {
    const files = payload.files ?? [];
    return files.length === 1 ? files[0] : `${files.length} files: ${files.join(', ')}`;
  }
  return (payload.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
}

// --- history store ----------------------------------------------------------

let items: ClipboardHistoryItem[] = loadLocal();
let version = 0;
const listeners = new Set<() => void>();

function emit() {
  version += 1;
  for (const listener of listeners) listener();
}

function loadLocal(): ClipboardHistoryItem[] {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ClipboardHistoryItem[];
    return Array.isArray(parsed) ? parsed.filter((item) => item?.hash) : [];
  } catch {
    return [];
  }
}

function saveLocal() {
  try {
    if (!persistEnabled()) {
      localStorage.removeItem(LOCAL_KEY);
      return;
    }
    localStorage.setItem(LOCAL_KEY, JSON.stringify(items));
  } catch {
    // Quota (large images): drop image payloads and retry once.
    try {
      const slim = items.map((item) =>
        item.kind === 'image' ? { ...item, imageDataUrl: null } : item,
      );
      localStorage.setItem(LOCAL_KEY, JSON.stringify(slim));
    } catch {
      // History stays in memory for the session.
    }
  }
}

function sortItems() {
  items.sort((a, b) =>
    a.pinned === b.pinned ? b.updatedAt.localeCompare(a.updatedAt) : a.pinned ? -1 : 1,
  );
}

function pruneLocal() {
  const limit = clipboardHistorySize();
  let unpinned = 0;
  items = items.filter((item) => {
    if (item.pinned) return true;
    unpinned += 1;
    return unpinned <= limit;
  });
}

export function getClipboardHistory(): ClipboardHistoryItem[] {
  return items;
}

export function useClipboardHistory(): ClipboardHistoryItem[] {
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => version,
    () => version,
  );
  return items;
}

// --- server sync --------------------------------------------------------------

export interface ClipboardSyncHandler {
  add: (item: ClipboardHistoryItem) => Promise<number | null>;
  remove: (serverId: number) => Promise<void>;
  setPinned: (serverId: number, pinned: boolean) => Promise<void>;
  clear: (keepPinned: boolean) => Promise<void>;
  prune: (limit: number) => Promise<void>;
}

let syncHandler: ClipboardSyncHandler | null = null;

export function setClipboardSyncHandler(handler: ClipboardSyncHandler | null) {
  syncHandler = handler;
}

/** Merge server items into local history (server wins on hash match). */
export function mergeServerClipboard(serverItems: ClipboardHistoryItem[]) {
  const byHash = new Map(items.map((item) => [item.hash, item]));
  for (const serverItem of serverItems) {
    const local = byHash.get(serverItem.hash);
    if (local) {
      local.serverId = serverItem.serverId;
      local.pinned = local.pinned || serverItem.pinned;
      if (serverItem.updatedAt > local.updatedAt) local.updatedAt = serverItem.updatedAt;
      if (!local.imageDataUrl && serverItem.imageDataUrl) {
        local.imageDataUrl = serverItem.imageDataUrl;
      }
    } else {
      items.push(serverItem);
    }
  }
  sortItems();
  pruneLocal();
  saveLocal();
  emit();
}

function syncAdd(item: ClipboardHistoryItem) {
  if (!syncHandler || !persistEnabled()) return;
  syncHandler
    .add(item)
    .then((serverId) => {
      if (serverId !== null && item.serverId !== serverId) {
        item.serverId = serverId;
        saveLocal();
        emit();
      }
    })
    .catch(() => undefined);
  syncHandler.prune(clipboardHistorySize()).catch(() => undefined);
}

// --- recording ----------------------------------------------------------------

let localCounter = 0;

export function recordClipboard(payload: ClipboardPayload, source?: string): void {
  if (!captureEnabled()) return;
  const kind: ClipboardKind = payload.files?.length
    ? 'files'
    : payload.imageDataUrl
      ? 'image'
      : payload.html
        ? 'html'
        : 'text';
  const text = (payload.files?.length ? payload.files.join('\n') : (payload.text ?? '')).slice(
    0,
    MAX_TEXT,
  );
  const html = (payload.html ?? '').slice(0, MAX_TEXT);
  const imageDataUrl =
    payload.imageDataUrl && payload.imageDataUrl.length <= MAX_IMAGE_DATA_URL
      ? payload.imageDataUrl
      : null;
  if (kind !== 'image' && !text && !html) return;
  if (kind === 'image' && !imageDataUrl) return;
  const hash = hashPayload(kind, text, html, imageDataUrl ?? '');
  const now = new Date().toISOString();
  const existing = items.find((item) => item.hash === hash);
  if (existing) {
    existing.updatedAt = now;
    if (source) existing.source = source;
    sortItems();
    saveLocal();
    emit();
    syncAdd(existing);
    return;
  }
  localCounter += 1;
  const item: ClipboardHistoryItem = {
    localId: `clip-${Date.now().toString(36)}-${localCounter}`,
    serverId: null,
    kind,
    text: text || null,
    html: html || null,
    imageDataUrl,
    preview: previewFor(kind, payload),
    source: source ?? null,
    pinned: false,
    hash,
    createdAt: now,
    updatedAt: now,
  };
  items.unshift(item);
  sortItems();
  pruneLocal();
  saveLocal();
  emit();
  syncAdd(item);
}

export function setClipboardPinned(localId: string, pinned: boolean) {
  const item = items.find((entry) => entry.localId === localId);
  if (!item) return;
  item.pinned = pinned;
  sortItems();
  saveLocal();
  emit();
  if (item.serverId !== null) {
    syncHandler?.setPinned(item.serverId, pinned).catch(() => undefined);
  }
}

export function removeClipboardItem(localId: string) {
  const item = items.find((entry) => entry.localId === localId);
  items = items.filter((entry) => entry.localId !== localId);
  saveLocal();
  emit();
  if (item?.serverId !== null && item?.serverId !== undefined) {
    syncHandler?.remove(item.serverId).catch(() => undefined);
  }
}

export function clearClipboardHistory(keepPinned = true) {
  items = keepPinned ? items.filter((item) => item.pinned) : [];
  saveLocal();
  emit();
  syncHandler?.clear(keepPinned).catch(() => undefined);
}

// --- low-level clipboard access -------------------------------------------------

export function clipboardSupported(): boolean {
  return typeof navigator !== 'undefined' && Boolean(navigator.clipboard);
}

export async function clipboardPermission(
  name: 'clipboard-read' | 'clipboard-write',
): Promise<PermissionState | 'unsupported'> {
  try {
    const status = await navigator.permissions.query({
      name: name as PermissionName,
    });
    return status.state;
  } catch {
    return 'unsupported';
  }
}

function execCommandCopy(text: string): boolean {
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  textarea.remove();
  return ok;
}

function deniedToast(action: string) {
  toast.add({
    title: `Clipboard ${action} blocked`,
    description:
      action === 'paste'
        ? 'The browser denied clipboard access. Use ⌘V / Ctrl+V instead.'
        : 'The browser denied clipboard access.',
  });
}

export async function writeClipboardText(
  text: string,
  options: WriteOptions = {},
): Promise<boolean> {
  let ok = false;
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      ok = execCommandCopy(text);
    }
  } else {
    ok = execCommandCopy(text);
  }
  if (ok) {
    if (options.history !== false) recordClipboard({ text }, options.source);
  } else if (!options.quiet) {
    deniedToast('copy');
  }
  return ok;
}

export async function writeClipboardRich(
  payload: ClipboardPayload,
  options: WriteOptions = {},
): Promise<boolean> {
  const text = payload.text ?? '';
  let ok = false;
  if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
    try {
      const parts: Record<string, Blob> = {};
      if (text) parts['text/plain'] = new Blob([text], { type: 'text/plain' });
      if (payload.html) parts['text/html'] = new Blob([payload.html], { type: 'text/html' });
      if (payload.imageBlob) parts[payload.imageBlob.type || 'image/png'] = payload.imageBlob;
      await navigator.clipboard.write([new ClipboardItem(parts)]);
      ok = true;
    } catch {
      ok = false;
    }
  }
  if (!ok && text) ok = await writeClipboardText(text, { ...options, history: false });
  if (ok && options.history !== false) recordClipboard(payload, options.source);
  if (!ok && !options.quiet) deniedToast('copy');
  return ok;
}

export async function writeClipboardImage(
  blob: Blob,
  options: WriteOptions = {},
): Promise<boolean> {
  const imageDataUrl = await blobToDataUrl(blob).catch(() => undefined);
  return writeClipboardRich({ imageBlob: blob, imageDataUrl }, options);
}

export async function readClipboardText(options: { quiet?: boolean } = {}): Promise<string | null> {
  if (!navigator.clipboard?.readText) {
    if (!options.quiet) deniedToast('paste');
    return null;
  }
  try {
    return await navigator.clipboard.readText();
  } catch {
    if (!options.quiet) deniedToast('paste');
    return null;
  }
}

export async function readClipboardPayload(
  options: { quiet?: boolean } = {},
): Promise<ClipboardPayload | null> {
  if (navigator.clipboard?.read) {
    try {
      const entries = await navigator.clipboard.read();
      const payload: ClipboardPayload = {};
      for (const entry of entries) {
        for (const type of entry.types) {
          if (type === 'text/plain') {
            payload.text = await (await entry.getType(type)).text();
          } else if (type === 'text/html') {
            payload.html = await (await entry.getType(type)).text();
          } else if (type.startsWith('image/')) {
            payload.imageBlob = await entry.getType(type);
            payload.imageDataUrl = await blobToDataUrl(payload.imageBlob).catch(() => undefined);
          }
        }
      }
      return payload;
    } catch {
      // Fall through to text-only read.
    }
  }
  const text = await readClipboardText(options);
  return text === null ? null : { text };
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Could not read blob'));
    reader.readAsDataURL(blob);
  });
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const response = await fetch(dataUrl);
  return response.blob();
}

/** Re-copy a history item to the system clipboard (bumps it in history). */
export async function copyHistoryItem(item: ClipboardHistoryItem): Promise<boolean> {
  if (item.kind === 'image' && item.imageDataUrl) {
    const blob = await dataUrlToBlob(item.imageDataUrl).catch(() => null);
    if (blob) return writeClipboardImage(blob, { source: 'Clipboard history' });
    return false;
  }
  if (item.kind === 'html' && item.html) {
    return writeClipboardRich(
      { text: item.text ?? '', html: item.html },
      { source: 'Clipboard history' },
    );
  }
  return writeClipboardText(item.text ?? '', { source: 'Clipboard history' });
}

// --- selection / editable helpers -------------------------------------------------

export function isSensitiveTarget(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null;
  if (!element?.closest) return false;
  return Boolean(element.closest('input[type="password"], [data-clipboard-sensitive]'));
}

export function editableOf(target: EventTarget | null): HTMLElement | null {
  const element = target as HTMLElement | null;
  if (!element?.closest) return null;
  const editable = element.closest<HTMLElement>(
    'input, textarea, [contenteditable="true"], [contenteditable=""]',
  );
  if (!editable) return null;
  if (editable instanceof HTMLInputElement) {
    const nonText = ['checkbox', 'radio', 'file', 'button', 'submit', 'reset', 'range', 'color'];
    if (nonText.includes(editable.type)) return null;
  }
  return editable;
}

export function isReadOnlyEditable(element: HTMLElement): boolean {
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    return element.readOnly || element.disabled;
  }
  return element.getAttribute('contenteditable') === 'false';
}

export function selectionTextIn(element?: HTMLElement | null): string {
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    const { selectionStart, selectionEnd, value } = element;
    if (selectionStart !== null && selectionEnd !== null && selectionEnd > selectionStart) {
      return value.slice(selectionStart, selectionEnd);
    }
    return '';
  }
  return window.getSelection()?.toString() ?? '';
}

export function selectionHtml(): string {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return '';
  const container = document.createElement('div');
  container.appendChild(selection.getRangeAt(0).cloneContents());
  return container.innerHTML;
}

/** Insert text (or HTML into contenteditable) at the caret of an editable. */
export function insertIntoEditable(element: HTMLElement, payload: ClipboardPayload): boolean {
  element.focus();
  const isContentEditable =
    !(element instanceof HTMLInputElement) && !(element instanceof HTMLTextAreaElement);
  if (isContentEditable && payload.html) {
    if (document.execCommand('insertHTML', false, payload.html)) return true;
  }
  const text = payload.text ?? '';
  if (!text) return false;
  if (document.execCommand('insertText', false, text)) return true;
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    const start = element.selectionStart ?? element.value.length;
    const end = element.selectionEnd ?? start;
    element.setRangeText(text, start, end, 'end');
    element.dispatchEvent(new InputEvent('input', { bubbles: true, data: text }));
    return true;
  }
  return false;
}

export function selectAllIn(element: HTMLElement | null): void {
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    element.focus();
    element.select();
    return;
  }
  if (element) {
    element.focus();
    const range = document.createRange();
    range.selectNodeContents(element);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    return;
  }
  document.execCommand('selectAll');
}

// --- context providers -------------------------------------------------------------

export interface ClipboardContextProvider {
  canCut?: (target: HTMLElement | null) => boolean;
  canCopy?: (target: HTMLElement | null) => boolean;
  canPaste?: (target: HTMLElement | null) => boolean;
  canSelectAll?: (target: HTMLElement | null) => boolean;
  cut?: (target: HTMLElement | null) => void | Promise<void>;
  copy?: (target: HTMLElement | null) => void | Promise<void>;
  paste?: (target: HTMLElement | null) => void | Promise<void>;
  selectAll?: (target: HTMLElement | null) => void;
  /** Extra menu items above the clipboard section. */
  extraItems?: { id: string; label: string; disabled?: boolean; onSelect: () => void }[];
}

const providers = new WeakMap<Element, ClipboardContextProvider>();

export function registerClipboardProvider(
  element: Element,
  provider: ClipboardContextProvider,
): () => void {
  providers.set(element, provider);
  return () => {
    if (providers.get(element) === provider) providers.delete(element);
  };
}

export function findClipboardProvider(target: EventTarget | null): ClipboardContextProvider | null {
  let element = target as Element | null;
  while (element) {
    const provider = providers.get(element);
    if (provider) return provider;
    element = element.parentElement;
  }
  return null;
}

// --- internal file clipboard --------------------------------------------------------

export interface FileClipboard {
  paths: string[];
  mode: 'copy' | 'cut';
}

let fileClipboard: FileClipboard | null = null;
const fileListeners = new Set<() => void>();

export function setFileClipboard(next: FileClipboard | null) {
  fileClipboard = next;
  for (const listener of fileListeners) listener();
  if (next) {
    recordClipboard({ files: next.paths }, next.mode === 'cut' ? 'Files (cut)' : 'Files');
  }
}

export function getFileClipboard(): FileClipboard | null {
  return fileClipboard;
}

export function useFileClipboard(): FileClipboard | null {
  useSyncExternalStore(
    (listener) => {
      fileListeners.add(listener);
      return () => fileListeners.delete(listener);
    },
    () => fileClipboard,
    () => fileClipboard,
  );
  return fileClipboard;
}

// --- manager open state + last editable ------------------------------------------------

let managerOpen = false;
const managerListeners = new Set<() => void>();
let lastEditable: HTMLElement | null = null;

export function openClipboardManager() {
  managerOpen = true;
  for (const listener of managerListeners) listener();
}

export function closeClipboardManager() {
  managerOpen = false;
  for (const listener of managerListeners) listener();
}

export function useClipboardManagerOpen(): boolean {
  useSyncExternalStore(
    (listener) => {
      managerListeners.add(listener);
      return () => managerListeners.delete(listener);
    },
    () => managerOpen,
    () => managerOpen,
  );
  return managerOpen;
}

export function getLastEditable(): HTMLElement | null {
  return lastEditable && document.contains(lastEditable) ? lastEditable : null;
}

// --- global capture -----------------------------------------------------------------------

let captureInstalled = false;

/**
 * Record copy/cut/paste anywhere in the app into history and track the
 * last focused editable (for paste-back from the manager). Sensitive
 * targets are skipped. Install once from the shell.
 */
export function installClipboardCapture(): () => void {
  if (captureInstalled) return () => undefined;
  captureInstalled = true;

  const onCopyCut = (event: ClipboardEvent) => {
    if (isSensitiveTarget(event.target)) return;
    const editable = editableOf(event.target);
    const text = selectionTextIn(editable);
    if (!text) return;
    const html = editable ? '' : selectionHtml();
    recordClipboard(
      html && html !== text ? { text, html } : { text },
      event.type === 'cut' ? 'Cut' : 'Copy',
    );
  };

  const onPaste = (event: ClipboardEvent) => {
    if (isSensitiveTarget(event.target)) return;
    const data = event.clipboardData;
    if (!data) return;
    const files = [...data.files];
    const image = files.find((file) => file.type.startsWith('image/'));
    if (image) {
      void blobToDataUrl(image)
        .then((imageDataUrl) => recordClipboard({ imageDataUrl }, 'Paste'))
        .catch(() => undefined);
      return;
    }
    const text = data.getData('text/plain');
    const html = data.getData('text/html');
    if (text || html) {
      recordClipboard(html && html !== text ? { text, html } : { text }, 'Paste');
    }
  };

  const onFocusIn = (event: FocusEvent) => {
    const editable = editableOf(event.target);
    if (editable && !isSensitiveTarget(event.target)) lastEditable = editable;
  };

  document.addEventListener('copy', onCopyCut, true);
  document.addEventListener('cut', onCopyCut, true);
  document.addEventListener('paste', onPaste, true);
  document.addEventListener('focusin', onFocusIn, true);
  return () => {
    captureInstalled = false;
    document.removeEventListener('copy', onCopyCut, true);
    document.removeEventListener('cut', onCopyCut, true);
    document.removeEventListener('paste', onPaste, true);
    document.removeEventListener('focusin', onFocusIn, true);
  };
}
