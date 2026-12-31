/** Part 2 of 2 — split from ../image-collaboration.ts; entry re-exports all parts. */
import {
  type CollaborationState,
  clamp01,
  type EditLock,
  effectiveRole,
  extractMentions,
  guestAuthorId,
  guestCommentLink,
  isEmail,
  type MentionNotification,
  normalizeEmail,
  normalizePresenceRect,
  type OfflineOp,
  type PresenceEntry,
  type PresenceRect,
  presenceColor,
  type SharedLibrary,
  type VersionEntry,
} from '@dockflow/lib/image/image-collaboration/part-01';
export function replyToComment(
  state: CollaborationState,
  commentId: string,
  reply: { id: string; authorId: string; authorName: string; body: string; now?: Date | undefined },
): CollaborationState {
  const body = reply.body.trim().slice(0, 4000);
  if (!body) throw new Error('Reply body is required');
  const now = (reply.now ?? new Date()).toISOString();
  return {
    ...state,
    updatedAt: now,
    comments: state.comments.map((c) =>
      c.id === commentId
        ? {
            ...c,
            updatedAt: now,
            replies: [
              ...c.replies,
              {
                id: reply.id,
                authorId: reply.authorId,
                authorName: reply.authorName.slice(0, 100) || 'Guest',
                body,
                mentions: extractMentions(body),
                createdAt: now,
              },
            ].slice(-100),
          }
        : c,
    ),
  };
}

export function replyAsGuest(
  state: CollaborationState,
  commentId: string,
  reply: {
    tokenHash: string;
    id: string;
    guestName: string;
    body: string;
    now?: Date | undefined;
  },
): CollaborationState {
  const now = reply.now ?? new Date();
  const link = guestCommentLink(state, reply.tokenHash, now);
  if (!link) throw new Error('Guest commenting is not enabled for this link');
  if (!state.comments.some((c) => c.id === commentId)) {
    throw new Error('Comment not found');
  }
  const name = reply.guestName.trim().slice(0, 92);
  if (!name) throw new Error('Guest name is required');
  return replyToComment(state, commentId, {
    id: reply.id,
    authorId: guestAuthorId(link.id),
    authorName: `${name} (guest)`,
    body: reply.body,
    now,
  });
}

export function setCommentResolved(
  state: CollaborationState,
  commentId: string,
  resolved: boolean,
  byUserId: string,
  now = new Date(),
): CollaborationState {
  return {
    ...state,
    updatedAt: now.toISOString(),
    comments: state.comments.map((c) =>
      c.id === commentId
        ? {
            ...c,
            resolved,
            resolvedBy: resolved ? byUserId : null,
            resolvedAt: resolved ? now.toISOString() : null,
            updatedAt: now.toISOString(),
          }
        : c,
    ),
  };
}

export const commentSummary = (state: CollaborationState) => ({
  total: state.comments.length,
  unresolved: state.comments.filter((c) => !c.resolved).length,
  resolved: state.comments.filter((c) => c.resolved).length,
  replies: state.comments.reduce((n, c) => n + c.replies.length, 0),
  mentions: [
    ...new Set(
      state.comments.flatMap((c) => [...c.mentions, ...c.replies.flatMap((r) => r.mentions)]),
    ),
  ],
});

/** Handles a participant answers to: full email, email local-part and
 * the dotted display-name slug ("Ada Lovelace" → "ada.lovelace"). */
const mentionHandles = (email: string | null, displayName: string | null): string[] => {
  const handles = new Set<string>();
  if (email) {
    handles.add(email);
    const local = email.split('@')[0];
    if (local) handles.add(local);
  }
  if (displayName) {
    const slug = displayName
      .toLowerCase()
      .replace(/[^\w.+-]+/g, '.')
      .replace(/^\.+|\.+$/g, '');
    if (slug.length >= 2) handles.add(slug);
  }
  return [...handles];
};

/** Participants a mention list actually reaches: the owner plus
 * accepted invitees with a bound account. Pending/declined/revoked
 * invites and the author themselves never receive a notification, and
 * each person is reached at most once however many handles matched. */
export function mentionRecipients(
  state: CollaborationState,
  mentions: string[],
  authorId: string,
): { recipientId: string; recipientEmail: string | null }[] {
  const wanted = new Set(mentions.map((m) => m.toLowerCase()));
  const people = [
    { recipientId: state.ownerId, recipientEmail: state.ownerEmail, displayName: null },
    ...state.invites
      .filter((i) => i.status === 'accepted' && i.userId)
      .map((i) => ({
        recipientId: i.userId as string,
        recipientEmail: i.email,
        displayName: i.displayName,
      })),
  ];
  const seen = new Set<string>();
  return people
    .filter((person) => {
      if (person.recipientId === authorId || seen.has(person.recipientId)) return false;
      if (!mentionHandles(person.recipientEmail, person.displayName).some((h) => wanted.has(h))) {
        return false;
      }
      seen.add(person.recipientId);
      return true;
    })
    .map(({ recipientId, recipientEmail }) => ({ recipientId, recipientEmail }));
}

/** Deliver one notification per mentioned participant for a comment or
 * reply. Ids are derived from comment/reply/recipient, so re-delivering
 * the same mention (retry, replay) is a no-op rather than a duplicate. */
export function deliverMentionNotifications(
  state: CollaborationState,
  input: {
    commentId: string;
    replyId?: string | null;
    authorId: string;
    authorName: string;
    body: string;
    now?: Date | undefined;
  },
): { state: CollaborationState; delivered: MentionNotification[] } {
  const now = (input.now ?? new Date()).toISOString();
  const existing = new Set(state.notifications.map((n) => n.id));
  const delivered = mentionRecipients(state, extractMentions(input.body), input.authorId)
    .map(
      (recipient): MentionNotification => ({
        id: `${input.commentId}:${input.replyId ?? 'pin'}:${recipient.recipientId}`,
        recipientId: recipient.recipientId,
        recipientEmail: recipient.recipientEmail,
        commentId: input.commentId,
        replyId: input.replyId ?? null,
        authorId: input.authorId,
        authorName: input.authorName.slice(0, 100) || 'Guest',
        excerpt: input.body.trim().slice(0, 200),
        createdAt: now,
        readAt: null,
      }),
    )
    .filter((n) => !existing.has(n.id));
  if (delivered.length === 0) return { state, delivered };
  return {
    state: {
      ...state,
      notifications: [...state.notifications, ...delivered].slice(-500),
      updatedAt: now,
    },
    delivered,
  };
}

const ownsNotification = (n: MentionNotification, user: { id: string; email?: string | null }) =>
  n.recipientId === user.id ||
  (user.email != null && n.recipientEmail === normalizeEmail(user.email));

/** The caller's own mention inbox, newest first, with unread count.
 * Other participants' notifications are never included. */
export function mentionInbox(
  state: CollaborationState,
  user: { id: string; email?: string | null },
): { notifications: MentionNotification[]; unread: number } {
  const notifications = state.notifications
    .filter((n) => ownsNotification(n, user))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return { notifications, unread: notifications.filter((n) => !n.readAt).length };
}

/** Mark the caller's notifications read (all of them, or only the ids
 * given). Already-read entries keep their original readAt. */
export function markMentionNotificationsRead(
  state: CollaborationState,
  user: { id: string; email?: string | null },
  ids?: string[],
  now = new Date(),
): { state: CollaborationState; marked: number } {
  const wanted = ids ? new Set(ids) : null;
  let marked = 0;
  const notifications = state.notifications.map((n) => {
    if (n.readAt || !ownsNotification(n, user) || (wanted && !wanted.has(n.id))) return n;
    marked += 1;
    return { ...n, readAt: now.toISOString() };
  });
  if (marked === 0) return { state, marked };
  return { state: { ...state, notifications, updatedAt: now.toISOString() }, marked };
}

export function upsertPresence(
  state: CollaborationState,
  entry: Omit<PresenceEntry, 'color' | 'updatedAt' | 'selection'> & {
    selection?: PresenceRect | null | undefined;
    now?: Date | undefined;
  },
): CollaborationState {
  const now = (entry.now ?? new Date()).toISOString();
  const next: PresenceEntry = {
    userId: entry.userId,
    name: entry.name.slice(0, 100) || 'Collaborator',
    color: presenceColor(entry.userId),
    cursor: entry.cursor ? { x: clamp01(entry.cursor.x), y: clamp01(entry.cursor.y) } : null,
    selectionLabel: entry.selectionLabel?.slice(0, 200) ?? null,
    selection: normalizePresenceRect(entry.selection),
    layerId: entry.layerId,
    updatedAt: now,
  };
  return {
    ...state,
    presence: [...state.presence.filter((p) => p.userId !== entry.userId), next].slice(-50),
  };
}

export const activePresence = (state: CollaborationState, now = new Date(), ttlMs = 45_000) => {
  const ttl = Number.isFinite(ttlMs) && ttlMs > 0 ? ttlMs : 45_000;
  return state.presence.filter((p) => {
    const age = now.getTime() - Date.parse(p.updatedAt);
    // Future timestamps (clock skew / forged heartbeat) are not
    // presence: without the lower bound they would linger for the
    // whole skew plus the TTL.
    return age >= 0 && age <= ttl;
  });
};

/** Live remote peers for cursor/selection rendering: active heartbeats
 * only, never the viewer's own entry. */
export const remotePresence = (
  state: CollaborationState,
  selfUserId: string,
  now = new Date(),
  ttlMs = 45_000,
) => activePresence(state, now, ttlMs).filter((p) => p.userId !== selfUserId);

/** Follow-mode target: a peer's live cursor/selection/layer, or null once
 * their heartbeat goes stale (follow detaches instead of chasing a ghost). */
export function followTarget(
  state: CollaborationState,
  peerUserId: string,
  now = new Date(),
  ttlMs = 45_000,
) {
  const peer = activePresence(state, now, ttlMs).find((p) => p.userId === peerUserId);
  return peer
    ? {
        userId: peer.userId,
        name: peer.name,
        color: peer.color,
        cursor: peer.cursor,
        selection: peer.selection,
        selectionLabel: peer.selectionLabel,
        layerId: peer.layerId,
      }
    : null;
}

/** Lock-based co-editing: one editor holds the lock; it expires so a
 * crashed tab never wedges the document. Same user re-acquiring renews. */
export function acquireLock(
  state: CollaborationState,
  user: { id: string; name: string },
  now = new Date(),
  ttlMs = 120_000,
): { state: CollaborationState; acquired: boolean; heldBy: EditLock | null } {
  const current = state.lock;
  if (current && current.userId !== user.id && Date.parse(current.expiresAt) > now.getTime()) {
    return { state, acquired: false, heldBy: current };
  }
  // Junk TTLs must not yield an acquired-but-already-expired lock (or
  // an Invalid Date): clamp to [5s, 15min], default 120s.
  const ttl = Number.isFinite(ttlMs) ? Math.min(900_000, Math.max(5_000, ttlMs)) : 120_000;
  const lock: EditLock = {
    userId: user.id,
    name: user.name.slice(0, 100) || 'Collaborator',
    acquiredAt: current?.userId === user.id ? current.acquiredAt : now.toISOString(),
    expiresAt: new Date(now.getTime() + ttl).toISOString(),
  };
  return { state: { ...state, lock, updatedAt: now.toISOString() }, acquired: true, heldBy: lock };
}

export const releaseLock = (state: CollaborationState, userId: string, force = false) =>
  state.lock && (force || state.lock.userId === userId)
    ? { ...state, lock: null, updatedAt: new Date().toISOString() }
    : state;

export const lockStatus = (state: CollaborationState, now = new Date()) =>
  state.lock && Date.parse(state.lock.expiresAt) > now.getTime() ? state.lock : null;

export function addVersionEntry(
  state: CollaborationState,
  entry: VersionEntry,
  cap = 50,
): CollaborationState {
  return {
    ...state,
    versions: [...state.versions.filter((v) => v.id !== entry.id), entry].slice(-cap),
    updatedAt: entry.createdAt,
  };
}

export type SyncStatus = 'synced' | 'ahead' | 'behind' | 'conflict' | 'offline' | 'never-synced';

export function syncStatus(input: {
  localUpdatedAt: string | null;
  cloudUpdatedAt: string | null;
  lastSyncedAt: string | null;
  queuedOps: number;
  offline: boolean;
}): { status: SyncStatus; message: string } {
  if (input.offline) {
    return {
      status: 'offline',
      message: input.queuedOps
        ? `Offline — ${input.queuedOps} operation(s) queued for sync`
        : 'Offline — changes are cached locally',
    };
  }
  if (!input.lastSyncedAt) return { status: 'never-synced', message: 'Not synced yet' };
  const local = input.localUpdatedAt ? Date.parse(input.localUpdatedAt) : 0;
  const cloud = input.cloudUpdatedAt ? Date.parse(input.cloudUpdatedAt) : 0;
  const synced = Date.parse(input.lastSyncedAt);
  const localAhead = local > synced || input.queuedOps > 0;
  const cloudAhead = cloud > synced;
  if (localAhead && cloudAhead)
    return { status: 'conflict', message: 'Both copies changed since last sync' };
  if (localAhead) return { status: 'ahead', message: 'Local changes waiting to sync' };
  if (cloudAhead) return { status: 'behind', message: 'A newer cloud version is available' };
  return { status: 'synced', message: 'All changes synced' };
}

/** Queue an offline operation; re-queueing the same kind+target coalesces
 * (latest label wins) so a long offline stroke session stays one entry. */
export function queueOfflineOp(state: CollaborationState, op: OfflineOp): CollaborationState {
  const rest = state.sync.queuedOps.filter((o) => !(o.kind === op.kind && o.target === op.target));
  return {
    ...state,
    sync: { ...state.sync, offline: true, queuedOps: [...rest, op].slice(-200) },
  };
}

export function flushOfflineQueue(state: CollaborationState, now = new Date()) {
  const flushed = state.sync.queuedOps;
  return {
    flushed,
    state: {
      ...state,
      updatedAt: now.toISOString(),
      sync: { lastSyncedAt: now.toISOString(), offline: false, queuedOps: [] },
    } satisfies CollaborationState,
  };
}

export function shareLibrary(
  state: CollaborationState,
  library: Omit<SharedLibrary, 'updatedAt'> & { now?: Date | undefined },
): CollaborationState {
  const now = (library.now ?? new Date()).toISOString();
  const entry: SharedLibrary = {
    id: library.id,
    name: library.name.slice(0, 120),
    kind: library.kind,
    ownerId: library.ownerId,
    visibility: library.visibility,
    sharedWith: library.sharedWith
      .filter((s) => isEmail(s.email))
      .map((s) => ({ email: normalizeEmail(s.email), role: s.role }))
      .slice(0, 100),
    itemCount: Math.max(0, Math.floor(library.itemCount)),
    updatedAt: now,
  };
  return {
    ...state,
    libraries: [...state.libraries.filter((l) => l.id !== entry.id), entry].slice(-50),
    updatedAt: now,
  };
}

export const teamWorkspaceSummary = (
  states: CollaborationState[],
  user: { id: string; email?: string | null },
) => {
  const sharedWithMe = states.filter(
    (s) => effectiveRole(s, user) !== null && s.ownerId !== user.id,
  );
  const sharedByMe = states.filter(
    (s) => s.ownerId === user.id && s.invites.some((i) => i.status === 'accepted'),
  );
  const libraries = states.flatMap((s) =>
    s.libraries.filter(
      (l) =>
        l.ownerId === user.id ||
        l.visibility === 'team' ||
        (user.email
          ? l.sharedWith.some((share) => share.email === normalizeEmail(user.email ?? ''))
          : false),
    ),
  );
  return {
    sharedWithMe: sharedWithMe.length,
    sharedByMe: sharedByMe.length,
    pendingInvites: states.reduce(
      (n, s) =>
        n +
        s.invites.filter(
          (i) => i.status === 'pending' && user.email && i.email === normalizeEmail(user.email),
        ).length,
      0,
    ),
    unresolvedComments: states.reduce((n, s) => n + commentSummary(s).unresolved, 0),
    libraries: libraries.length,
    libraryItems: libraries.reduce((n, l) => n + l.itemCount, 0),
  };
};

/** Fonts a document's type layers reference. */
export const documentFonts = (
  layers: { text?: { fontFamily?: string | undefined } | null | undefined }[],
) =>
  [
    ...new Set(layers.map((l) => l.text?.fontFamily?.trim()).filter((f): f is string => !!f)),
  ].sort();

export function fontSyncStatus(used: string[], available: string[], activated: string[]) {
  const availableSet = new Set(available.map((f) => f.toLowerCase()));
  const activatedSet = new Set(activated.map((f) => f.toLowerCase()));
  return used.map((family) => ({
    family,
    available: availableSet.has(family.toLowerCase()),
    activated: activatedSet.has(family.toLowerCase()),
    status: availableSet.has(family.toLowerCase())
      ? activatedSet.has(family.toLowerCase())
        ? ('activated' as const)
        : ('available' as const)
      : ('missing' as const),
  }));
}

export interface StockAsset {
  id: string;
  title: string;
  category: string;
  keywords: string[];
  license: string;
  attribution: string;
  width: number;
  height: number;
  colors: [string, string, string];
  motif: 'mountains' | 'waves' | 'city' | 'forest' | 'desert' | 'abstract' | 'sky' | 'texture';
}

/** Local stock catalogue: procedurally rendered server-side, royalty-free
 * within Dockflow; watermark preview until licensed on the document. */
export const STOCK_ASSETS: StockAsset[] = [
  {
    id: 'alpine-dawn',
    title: 'Alpine Dawn',
    category: 'Landscape',
    keywords: ['mountain', 'sunrise', 'alps', 'peak'],
    license: 'Dockflow Stock royalty-free',
    attribution: 'Dockflow Stock',
    width: 2400,
    height: 1600,
    colors: ['#f7c59f', '#7d5ba6', '#2d3142'],
    motif: 'mountains',
  },
  {
    id: 'coastal-waves',
    title: 'Coastal Waves',
    category: 'Landscape',
    keywords: ['ocean', 'sea', 'waves', 'beach'],
    license: 'Dockflow Stock royalty-free',
    attribution: 'Dockflow Stock',
    width: 2400,
    height: 1600,
    colors: ['#a8dadc', '#457b9d', '#1d3557'],
    motif: 'waves',
  },
  {
    id: 'city-dusk',
    title: 'City Dusk',
    category: 'Urban',
    keywords: ['city', 'skyline', 'dusk', 'buildings'],
    license: 'Dockflow Stock royalty-free',
    attribution: 'Dockflow Stock',
    width: 2400,
    height: 1600,
    colors: ['#ffb4a2', '#6d6875', '#22223b'],
    motif: 'city',
  },
  {
    id: 'pine-forest',
    title: 'Pine Forest',
    category: 'Nature',
    keywords: ['forest', 'pine', 'trees', 'mist'],
    license: 'Dockflow Stock royalty-free',
    attribution: 'Dockflow Stock',
    width: 2400,
    height: 1600,
    colors: ['#d8f3dc', '#40916c', '#1b4332'],
    motif: 'forest',
  },
  {
    id: 'desert-dunes',
    title: 'Desert Dunes',
    category: 'Landscape',
    keywords: ['desert', 'dunes', 'sand', 'minimal'],
    license: 'Dockflow Stock royalty-free',
    attribution: 'Dockflow Stock',
    width: 2400,
    height: 1600,
    colors: ['#ffe5d9', '#e5989b', '#6d6875'],
    motif: 'desert',
  },
  {
    id: 'gradient-aurora',
    title: 'Aurora Gradient',
    category: 'Abstract',
    keywords: ['gradient', 'aurora', 'abstract', 'background'],
    license: 'Dockflow Stock royalty-free',
    attribution: 'Dockflow Stock',
    width: 2400,
    height: 1600,
    colors: ['#80ffdb', '#5390d9', '#5e60ce'],
    motif: 'abstract',
  },
  {
    id: 'cloud-study',
    title: 'Cloud Study',
    category: 'Sky',
    keywords: ['sky', 'clouds', 'blue', 'calm'],
    license: 'Dockflow Stock royalty-free',
    attribution: 'Dockflow Stock',
    width: 2400,
    height: 1600,
    colors: ['#caf0f8', '#90e0ef', '#0077b6'],
    motif: 'sky',
  },
  {
    id: 'paper-texture',
    title: 'Paper Texture',
    category: 'Texture',
    keywords: ['paper', 'texture', 'grain', 'background'],
    license: 'Dockflow Stock royalty-free',
    attribution: 'Dockflow Stock',
    width: 2000,
    height: 2000,
    colors: ['#fefae0', '#e9edc9', '#ccd5ae'],
    motif: 'texture',
  },
  {
    id: 'slate-texture',
    title: 'Slate Texture',
    category: 'Texture',
    keywords: ['slate', 'stone', 'dark', 'texture'],
    license: 'Dockflow Stock royalty-free',
    attribution: 'Dockflow Stock',
    width: 2000,
    height: 2000,
    colors: ['#adb5bd', '#495057', '#212529'],
    motif: 'texture',
  },
  {
    id: 'meadow-light',
    title: 'Meadow Light',
    category: 'Nature',
    keywords: ['meadow', 'field', 'green', 'summer'],
    license: 'Dockflow Stock royalty-free',
    attribution: 'Dockflow Stock',
    width: 2400,
    height: 1600,
    colors: ['#fef9c3', '#84cc16', '#365314'],
    motif: 'forest',
  },
  {
    id: 'harbour-night',
    title: 'Harbour Night',
    category: 'Urban',
    keywords: ['harbour', 'night', 'water', 'lights'],
    license: 'Dockflow Stock royalty-free',
    attribution: 'Dockflow Stock',
    width: 2400,
    height: 1600,
    colors: ['#90e0ef', '#023e8a', '#03045e'],
    motif: 'waves',
  },
  {
    id: 'volcano-ridge',
    title: 'Volcano Ridge',
    category: 'Landscape',
    keywords: ['volcano', 'ridge', 'dramatic', 'mountain'],
    license: 'Dockflow Stock royalty-free',
    attribution: 'Dockflow Stock',
    width: 2400,
    height: 1600,
    colors: ['#ffd6a5', '#ca6702', '#370617'],
    motif: 'mountains',
  },
];

export const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function searchStock(query = '', category?: string): StockAsset[] {
  const q = fold(query.trim());
  return STOCK_ASSETS.filter((asset) => {
    if (category && fold(asset.category) !== fold(category)) return false;
    if (!q) return true;
    const haystack = fold(`${asset.title} ${asset.category} ${asset.keywords.join(' ')}`);
    return q.split(/\s+/).every((term) => haystack.includes(term));
  });
}

export const stockWatermarkPlan = (asset: StockAsset, licensed: boolean) => ({
  assetId: asset.id,
  watermark: !licensed,
  watermarkText: licensed ? null : `${asset.attribution} — preview`,
  licenseRequiredOnExport: !licensed,
  attribution: asset.attribution,
  terms: asset.license,
});

export function licenseStockAsset(
  state: CollaborationState,
  input: { id: string; assetId: string; licensedBy: string; terms: string; now?: Date | undefined },
): CollaborationState {
  if (state.licenses.some((l) => l.assetId === input.assetId)) return state;
  const now = (input.now ?? new Date()).toISOString();
  return {
    ...state,
    updatedAt: now,
    licenses: [
      ...state.licenses,
      {
        id: input.id,
        assetId: input.assetId,
        licensedBy: input.licensedBy,
        licensedAt: now,
        terms: input.terms.slice(0, 500),
        exportCount: 0,
      },
    ].slice(-100),
  };
}

/** Photoshop-on-web / mobile companion status for a viewport. */
export function responsiveStatus(widthPx: number, touch = false) {
  const width = Math.max(0, Math.floor(widthPx) || 0);
  const formFactor = width < 640 ? 'phone' : width < 1024 ? 'tablet' : 'desktop';
  return {
    formFactor,
    widthPx: width,
    touch,
    layout:
      formFactor === 'phone'
        ? 'single-column: canvas first, sections collapse, touch tool strip'
        : formFactor === 'tablet'
          ? 'canvas + collapsible inspector'
          : 'full workspace: canvas, tool strip and inspector',
    commentPins: true,
    coEditing: formFactor !== 'phone' ? 'presence + lock' : 'presence, lock and comments',
    offlineCache: true,
  };
}
