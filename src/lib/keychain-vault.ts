import { useMemo, useState } from 'react';
import { create } from 'zustand';
import { parseOtpInput } from './keychain-otp';
import type {
  CardPayload,
  DecryptedItem,
  IdentityPayload,
  ItemPayload,
  KeychainItemType,
  LoginPayload,
  NotePayload,
  VaultItemRecord,
  VaultRecord,
} from './keychain-types';

/**
 * Vault session state (memory only — never persisted). The vault key and
 * decrypted payloads exist only while unlocked; `lock()` zeroes the key
 * bytes and drops every decrypted payload. Item metadata records are kept
 * while locked so the list/search still render.
 */

export type VaultStatus = 'unknown' | 'no-vault' | 'locked' | 'unlocked';

interface VaultState {
  status: VaultStatus;
  vault: VaultRecord | null;
  vaultKey: Uint8Array | null;
  records: VaultItemRecord[];
  items: DecryptedItem[];
  setVault: (vault: VaultRecord | null) => void;
  setRecords: (records: VaultItemRecord[]) => void;
  unlock: (vaultKey: Uint8Array, items: DecryptedItem[]) => void;
  lock: () => void;
  upsertItem: (item: DecryptedItem) => void;
  removeItem: (id: string) => void;
}

export const useVaultStore = create<VaultState>()((set, get) => ({
  status: 'unknown',
  vault: null,
  vaultKey: null,
  records: [],
  items: [],
  setVault: (vault) =>
    set((state) => ({
      vault,
      status: !vault ? 'no-vault' : state.status === 'unlocked' ? 'unlocked' : 'locked',
    })),
  setRecords: (records) => set({ records }),
  unlock: (vaultKey, items) => set({ status: 'unlocked', vaultKey, items }),
  lock: () => {
    get().vaultKey?.fill(0);
    set({ status: get().vault ? 'locked' : 'no-vault', vaultKey: null, items: [] });
  },
  upsertItem: (item) =>
    set((state) => ({
      items: state.items.some((entry) => entry.record.id === item.record.id)
        ? state.items.map((entry) => (entry.record.id === item.record.id ? item : entry))
        : [...state.items, item],
      records: state.records.some((entry) => entry.id === item.record.id)
        ? state.records.map((entry) => (entry.id === item.record.id ? item.record : entry))
        : [...state.records, item.record],
    })),
  removeItem: (id) =>
    set((state) => ({
      items: state.items.filter((entry) => entry.record.id !== id),
      records: state.records.filter((entry) => entry.id !== id),
    })),
}));

/**
 * Typed view of the keychain tRPC router. The panel casts the generic
 * tRPC client to this until `keychain: keychainRouter` is wired into
 * `server/trpc.ts` (see integration notes); shapes mirror
 * `src/server/keychain.ts` exactly.
 */
export interface KeychainClient {
  keychain: {
    vault: {
      get: { query: () => Promise<VaultRecord | null> };
      create: {
        mutate: (input: {
          id: string;
          kdfSalt: string;
          kdfParams: VaultRecord['kdfParams'];
          wrappedKey: string;
          recoverySalt: string;
          recoveryWrappedKey: string;
        }) => Promise<VaultRecord>;
      };
      updateWrapped: {
        mutate: (
          input: Partial<
            Pick<
              VaultRecord,
              'kdfSalt' | 'kdfParams' | 'wrappedKey' | 'recoverySalt' | 'recoveryWrappedKey'
            >
          >,
        ) => Promise<VaultRecord>;
      };
      delete: { mutate: () => Promise<{ deleted: boolean }> };
    };
    items: {
      list: { query: () => Promise<VaultItemRecord[]> };
      create: { mutate: (input: ItemCreateInput) => Promise<VaultItemRecord> };
      bulkCreate: { mutate: (input: { items: ItemCreateInput[] }) => Promise<{ created: number }> };
      update: {
        mutate: (
          input: { id: string } & Partial<Omit<ItemCreateInput, 'id' | 'type'>>,
        ) => Promise<VaultItemRecord>;
      };
      trash: { mutate: (input: { id: string }) => Promise<VaultItemRecord> };
      restore: { mutate: (input: { id: string }) => Promise<VaultItemRecord> };
      deleteForever: { mutate: (input: { id: string }) => Promise<{ deleted: boolean }> };
      emptyTrash: { mutate: () => Promise<{ deleted: number }> };
    };
    hibp: {
      range: { query: (input: { prefix: string }) => Promise<{ body: string }> };
    };
  };
}

export interface ItemCreateInput {
  id: string;
  type: KeychainItemType;
  title: string;
  username: string;
  urls: string[];
  folder: string;
  tags: string[];
  favourite: boolean;
  encryptedPayload: string;
}

// --- search -------------------------------------------------------------------

export type KeychainCategory =
  'all' | 'favourites' | KeychainItemType | 'trash' | `folder:${string}`;

export interface KeychainSearch {
  query: string;
  setQuery: (query: string) => void;
  category: KeychainCategory;
  setCategory: (category: KeychainCategory) => void;
  /** Records after category + query filtering, favourites first. */
  filtered: VaultItemRecord[];
  folders: string[];
}

/**
 * Search/filter state for the vault list. Kept in a hook so the omnibar
 * contribution (parallel work, `useOmnibarContribution`) can drive the
 * same state: placeholder + suggestions from `filtered`, onChange ->
 * `setQuery`, onSubmit -> select first match. See integration notes.
 */
export function useKeychainSearch(records: VaultItemRecord[]): KeychainSearch {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<KeychainCategory>('all');
  const folders = useMemo(
    () =>
      [...new Set(records.map((record) => record.folder).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b),
      ),
    [records],
  );
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return records
      .filter((record) => {
        if (category === 'trash') return record.trashedAt !== null;
        if (record.trashedAt !== null) return false;
        if (category === 'favourites') return record.favourite;
        if (category.startsWith('folder:')) return record.folder === category.slice(7);
        if (category !== 'all') return record.type === category;
        return true;
      })
      .filter(
        (record) =>
          !needle ||
          record.title.toLowerCase().includes(needle) ||
          record.username.toLowerCase().includes(needle) ||
          record.folder.toLowerCase().includes(needle) ||
          record.tags.some((tag) => tag.toLowerCase().includes(needle)) ||
          record.urls.some((url) => url.toLowerCase().includes(needle)),
      )
      .sort((a, b) => Number(b.favourite) - Number(a.favourite) || a.title.localeCompare(b.title));
  }, [records, query, category]);
  return { query, setQuery, category, setCategory, filtered, folders };
}

// --- import / export ------------------------------------------------------------

export interface ImportedItem {
  type: KeychainItemType;
  title: string;
  username: string;
  urls: string[];
  folder: string;
  tags: string[];
  favourite: boolean;
  payload: ItemPayload;
}

function imported(
  partial: Partial<ImportedItem> & { type: KeychainItemType; payload: ItemPayload },
): ImportedItem {
  return {
    title: '',
    username: '',
    urls: [],
    folder: '',
    tags: [],
    favourite: false,
    ...partial,
  };
}

interface BitwardenItem {
  type?: number;
  name?: string;
  folderId?: string | null;
  favorite?: boolean;
  notes?: string | null;
  login?: {
    username?: string | null;
    password?: string | null;
    totp?: string | null;
    uris?: Array<{ uri?: string | null }> | null;
  } | null;
  card?: {
    cardholderName?: string | null;
    number?: string | null;
    expMonth?: string | null;
    expYear?: string | null;
    code?: string | null;
  } | null;
  identity?: Record<string, string | null | undefined> | null;
}

/** Parse a Bitwarden (unencrypted) JSON export. */
export function parseBitwardenJson(text: string): ImportedItem[] {
  const data = JSON.parse(text) as {
    folders?: Array<{ id: string; name: string }>;
    items?: BitwardenItem[];
  };
  if (!Array.isArray(data.items)) throw new Error('Not a Bitwarden export (missing items)');
  const folderName = new Map((data.folders ?? []).map((folder) => [folder.id, folder.name]));
  const items: ImportedItem[] = [];
  for (const entry of data.items) {
    const base = {
      title: entry.name ?? '',
      folder: entry.folderId ? (folderName.get(entry.folderId) ?? '') : '',
      favourite: Boolean(entry.favorite),
    };
    if (entry.type === 1 && entry.login) {
      items.push(
        imported({
          ...base,
          type: 'login',
          username: entry.login.username ?? '',
          urls: (entry.login.uris ?? []).map((uri) => uri.uri ?? '').filter(Boolean),
          payload: {
            password: entry.login.password ?? '',
            notes: entry.notes ?? '',
            totp: entry.login.totp ? parseOtpInput(entry.login.totp, entry.name ?? '') : null,
          } satisfies LoginPayload,
        }),
      );
    } else if (entry.type === 2) {
      items.push(
        imported({
          ...base,
          type: 'note',
          payload: { body: entry.notes ?? '' } satisfies NotePayload,
        }),
      );
    } else if (entry.type === 3 && entry.card) {
      const expiry = [entry.card.expMonth, entry.card.expYear].filter(Boolean).join('/');
      items.push(
        imported({
          ...base,
          type: 'card',
          payload: {
            cardholder: entry.card.cardholderName ?? '',
            number: entry.card.number ?? '',
            expiry,
            cvc: entry.card.code ?? '',
            pin: '',
            notes: entry.notes ?? '',
          } satisfies CardPayload,
        }),
      );
    } else if (entry.type === 4 && entry.identity) {
      const identity = entry.identity;
      items.push(
        imported({
          ...base,
          type: 'identity',
          username: identity.email ?? '',
          payload: {
            firstName: identity.firstName ?? '',
            lastName: identity.lastName ?? '',
            email: identity.email ?? '',
            phone: identity.phone ?? '',
            address: [identity.address1, identity.address2, identity.address3]
              .filter(Boolean)
              .join(', '),
            city: identity.city ?? '',
            postalCode: identity.postalCode ?? '',
            country: identity.country ?? '',
            company: identity.company ?? '',
            notes: entry.notes ?? '',
          } satisfies IdentityPayload,
        }),
      );
    }
  }
  return items;
}

/** Minimal RFC 4180 CSV parser (quotes, escaped quotes, CRLF). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') inQuotes = false;
      else field += char;
    } else if (char === '"') inQuotes = true;
    else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      if (row.some((cell) => cell.trim() !== '')) rows.push(row);
      row = [];
    } else field += char;
  }
  row.push(field);
  if (row.some((cell) => cell.trim() !== '')) rows.push(row);
  return rows;
}

const CSV_COLUMNS: Record<string, string[]> = {
  title: ['name', 'title', 'account', 'item'],
  username: ['username', 'user name', 'login_username', 'user', 'email'],
  password: ['password', 'login_password', 'pass'],
  url: ['url', 'website', 'login_uri', 'urls', 'web site', 'site'],
  notes: ['notes', 'note', 'extra', 'comment'],
  totp: ['totp', 'login_totp', 'otp', 'one-time password'],
  folder: ['folder', 'group', 'category'],
  favourite: ['favorite', 'favourite', 'fav'],
};

/** Parse a generic login CSV (Bitwarden / Chrome / 1Password headers). */
export function parseCsvImport(text: string): ImportedItem[] {
  const rows = parseCsv(text);
  if (rows.length < 2) throw new Error('CSV needs a header row and at least one item');
  const headers = rows[0].map((header) => header.trim().toLowerCase());
  const column = (key: string): number =>
    headers.findIndex((header) => CSV_COLUMNS[key].includes(header));
  const index = Object.fromEntries(Object.keys(CSV_COLUMNS).map((key) => [key, column(key)]));
  if (index.title < 0 && index.username < 0) {
    throw new Error('CSV headers not recognised (expected name/username/password/url…)');
  }
  const cell = (row: string[], key: string): string =>
    index[key] >= 0 ? (row[index[key]] ?? '').trim() : '';
  return rows.slice(1).map((row) => {
    const title = cell(row, 'title');
    const url = cell(row, 'url');
    return imported({
      type: 'login',
      title: title || url,
      username: cell(row, 'username'),
      urls: url ? [url] : [],
      folder: cell(row, 'folder'),
      favourite: /^(1|true|yes)$/i.test(cell(row, 'favourite')),
      payload: {
        password: cell(row, 'password'),
        notes: cell(row, 'notes'),
        totp: cell(row, 'totp') ? parseOtpInput(cell(row, 'totp'), title) : null,
      } satisfies LoginPayload,
    });
  });
}

/** Detect format by content/extension and parse an import file. */
export function parseImport(text: string, filename = ''): ImportedItem[] {
  const trimmed = text.trim();
  if (trimmed.startsWith('{') || filename.toLowerCase().endsWith('.json')) {
    return parseBitwardenJson(trimmed);
  }
  return parseCsvImport(text);
}

function csvCell(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/**
 * Plaintext CSV export (logins + OTP secrets). The UI must warn before
 * calling this — the file is unencrypted.
 */
export function toPlaintextCsv(items: DecryptedItem[]): string {
  const header = 'name,username,password,url,notes,totp,folder,favorite';
  const lines = items
    .filter((item) => !item.record.trashedAt)
    .map((item) => {
      const payload = item.payload as LoginPayload;
      const totp =
        item.record.type === 'login' && payload.totp
          ? payload.totp.secret
          : item.record.type === 'otp'
            ? (item.payload as { otp: { secret: string } }).otp.secret
            : '';
      return [
        item.record.title,
        item.record.username,
        item.record.type === 'login' ? payload.password : '',
        item.record.urls[0] ?? '',
        'notes' in item.payload ? String(item.payload.notes ?? '') : '',
        totp,
        item.record.folder,
        item.record.favourite ? '1' : '0',
      ]
        .map(csvCell)
        .join(',');
    });
  return [header, ...lines].join('\n');
}
