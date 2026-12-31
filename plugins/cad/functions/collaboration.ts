export type CadCollabRole = 'view' | 'comment' | 'edit' | 'admin';

export const CAD_COLLAB_ROLES: CadCollabRole[] = ['view', 'comment', 'edit', 'admin'];

export const ROLE_RANK: Record<CadCollabRole, number> = { view: 0, comment: 1, edit: 2, admin: 3 };

export interface CadCollabPermissions {
  view: boolean;
  comment: boolean;
  edit: boolean;
  share: boolean;
  lock: boolean;
}

export interface CadShare {
  email: string;
  userId: string | null;
  role: CadCollabRole;
  invitedBy: string;
  invitedAt: string;
}

export interface CadShareLink {
  id: string;
  tokenHash: string;
  role: 'view' | 'comment';
  isPublic: boolean;
  passwordSalt: string | null;
  passwordHash: string | null;
  expiresAt: string | null;
  createdBy: string;
  createdAt: string;
  revokedAt: string | null;
}

export type CadCommentTargetKind = 'design' | 'component' | 'face' | 'edge';

export interface CadMarkupStroke {
  points: { x: number; y: number }[];
  colour: string;
}

export interface CadCommentReply {
  id: string;
  authorId: string;
  authorName: string;
  body: string;
  mentions: string[];
  createdAt: string;
}

export interface CadComment extends CadCommentReply {
  target: { kind: CadCommentTargetKind; id: string; label: string };
  markup: CadMarkupStroke[];
  replies: CadCommentReply[];
  resolved: boolean;
  resolvedBy: string | null;
}

export interface CadActivityEntry {
  id: string;
  kind: 'share' | 'link' | 'comment' | 'lock' | 'save' | 'version' | 'job' | 'offline-sync';
  actorName: string;
  summary: string;
  createdAt: string;
}

export interface CadCollabLock {
  userId: string;
  userName: string;
  acquiredAt: string;
  expiresAt: string;
}

export interface CadCollaborationState {
  designId: number;
  ownerId: string;
  ownerName: string;
  shares: CadShare[];
  links: CadShareLink[];
  comments: CadComment[];
  activity: CadActivityEntry[];
  lock: CadCollabLock | null;
  updatedAt: string;
}

export const CAD_COLLAB_PREFIX = '__collab__:';

export type CadLinkVerdict =
  | { ok: true; link: CadShareLink }
  | { ok: false; reason: 'not-found' | 'revoked' | 'expired' | 'password' };

export interface CadPresenceEntry {
  userId: string;
  userName: string;
  colour: string;
  activeComponent: string | null;
  selection: string[];
  lastSeenAt: string;
}

export const CAD_PRESENCE_TTL_MS = 30_000;

export interface CadOfflineOp {
  id: string;
  kind: 'comment' | 'save';
  baseUpdatedAt: string;
  queuedAt: string;
  body?: string;
  target?: CadComment['target'];
  document?: unknown;
  name?: string;
}
export { appendCadActivity } from './append-cad-activity';
export { cadAuthorColour } from './cad-author-colour';
export { cadCollabRoleFor } from './cad-collab-role-for';
export { cadCollabRowName } from './cad-collab-row-name';
export { cadLinkVerdict } from './cad-link-verdict';
export { cadLockHeldByOther } from './cad-lock-held-by-other';
export { cadMentionNotifications } from './cad-mention-notifications';
export { cadRoleAtLeast } from './cad-role-at-least';
export { cadRolePermissions } from './cad-role-permissions';
export { emptyCadCollaboration } from './empty-cad-collaboration';
export { extractCadMentions } from './extract-cad-mentions';
export { isCadCollabRowName } from './is-cad-collab-row-name';
export { normalizeCadCollaboration } from './normalize-cad-collaboration';
export { parseCadCollabRowName } from './parse-cad-collab-row-name';
export { planCadOfflineSync } from './plan-cad-offline-sync';
export { pruneCadPresence } from './prune-cad-presence';
