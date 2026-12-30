import { HoverAnimatedIcon } from '@dockflow/plugin-document/components/pdf/animated-icon';
import type { Editor } from '@tiptap/react';
import { XIcon } from 'lucide-animated';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DatePicker } from '@/components/DatePicker';
import { HoverAnimatedIcon } from '@/components/pdf/hover-animated-icon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { getAccountLocale } from '@/lib/date-time/get-account-locale';
import { acquireLock } from '@/lib/document/acquire-lock';
import { activityFor } from '@/lib/document/activity-for';
import { appendActivity } from '@/lib/document/append-activity';
import { canEditDocument } from '@/lib/document/can-edit-document';
import type {
  ActivityEvent,
  Checkout,
  PresenceSession,
  RangeLock,
  ShareLink,
  ShareRole,
} from '@/lib/document/collaboration';
import { defaultShareLink } from '@/lib/document/default-share-link';
import { diffTextOps } from '@/lib/document/diff-text-ops';
import { joinPresence } from '@/lib/document/join-presence';
import { lockKey } from '@/lib/document/lock-key';
import { makeAuthor } from '@/lib/document/make-author';
import { releaseLock } from '@/lib/document/release-lock';
import { remoteCaretFlags } from '@/lib/document/remote-caret-flags';
import { shareLinkStatus } from '@/lib/document/share-link-status';
import {
  connectDocumentCollaboration,
  type DocumentCollaborationConnection,
} from '@/lib/document-collaboration-client/connect-document-collaboration';
import { getSettingsValues } from '@/lib/get-settings-values';

export const COLLABORATION_SETTINGS_KEY = 'dockflow-document-collaboration';

interface CollaborationState {
  authorName: string;
  share: ShareLink;
  checkout: Checkout | null;
  locks: RangeLock[];
  activity: ActivityEvent[];
  offline: boolean;
}

function loadState(): CollaborationState {
  const fallback: CollaborationState = {
    authorName: '',
    share: defaultShareLink(),
    checkout: null,
    locks: [],
    activity: [],
    offline: false,
  };
  try {
    const parsed = JSON.parse(
      readScopedMirror(COLLABORATION_SETTINGS_KEY) ?? '{}',
    ) as Partial<CollaborationState>;
    return {
      ...fallback,
      ...parsed,
      share: { ...defaultShareLink(), ...(parsed.share ?? {}) },
    };
  } catch {
    return fallback;
  }
}

/**
 * Collaboration bar (§21): presence, share permissions, paragraph lock,
 * exclusive check-out, offline queue toggle and activity feed. Live
 * multi-client transport status is stated honestly, never faked.
 */
export function DocumentCollaborationBar({
  editor,
  documentId = 'untitled',
  onClose,
}: {
  editor: Editor;
  documentId?: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [state, setState] = useState<CollaborationState>(loadState);
  const [authorDraft, setAuthorDraft] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const author = useMemo(
    () => makeAuthor(state.authorName || 'local-author', state.authorName || 'You'),
    [state.authorName],
  );
  const [remotePresence, setRemotePresence] = useState<PresenceSession[]>([]);
  const [transportStatus, setTransportStatus] = useState<'connecting' | 'live' | 'offline' | 'off'>(
    'connecting',
  );
  const connectionRef = useRef<DocumentCollaborationConnection | null>(null);
  const seqRef = useRef(0);
  const lastTextRef = useRef('');

  // Live transport (row 81): presence, locks and edit diffs over the
  // server websocket room; local-only when the setting says off.
  useEffect(() => {
    const settings = getSettingsValues();
    if (settings['document.collaborationTransport'] === 'off') {
      setTransportStatus('off');
      return;
    }
    const heartbeatSeconds =
      typeof settings['document.collaborationHeartbeatSeconds'] === 'number'
        ? settings['document.collaborationHeartbeatSeconds']
        : 15;
    lastTextRef.current = editor.getText();
    const connection = connectDocumentCollaboration({
      documentId,
      heartbeatSeconds,
      onPresence: setRemotePresence,
      onStatus: setTransportStatus,
      onLocks: (locks) => setState((prev) => ({ ...prev, locks })),
      onRemoteOp: (op) => {
        if (op.kind === 'insert') {
          editor.commands.insertContentAt(op.pos + 1, op.text);
        } else if (op.length > 0) {
          editor.commands.deleteRange({ from: op.pos + 1, to: op.pos + 1 + op.length });
        }
        lastTextRef.current = editor.getText();
      },
    });
    connectionRef.current = connection;
    const sendPresence = () => {
      const { from, to } = editor.state.selection;
      connection.sendPresence(from, from, to);
    };
    sendPresence();
    const onUpdate = () => {
      const text = editor.getText();
      const ops = diffTextOps(lastTextRef.current, text, author.id, seqRef.current);
      seqRef.current += Math.max(1, ops.length);
      lastTextRef.current = text;
      for (const op of ops) connection.sendOp(op);
      sendPresence();
    };
    editor.on('update', onUpdate);
    editor.on('selectionUpdate', sendPresence);
    return () => {
      editor.off('update', onUpdate);
      editor.off('selectionUpdate', sendPresence);
      connection.close();
      connectionRef.current = null;
    };
    // author.id is stable per name; reconnecting on rename is intended.
  }, [author.id, documentId, editor]);

  const sessions = useMemo(
    () => (remotePresence.length > 0 ? remotePresence : joinPresence([], author, Date.now())),
    [author, remotePresence],
  );
  const flags = remoteCaretFlags(sessions, author.id, editor.state.doc.content.size);
  const now = Date.now();
  const editable = canEditDocument(state.checkout, author.id);

  const save = (next: CollaborationState) => {
    setState(next);
    try {
      writeScopedMirror(COLLABORATION_SETTINGS_KEY, JSON.stringify(next));
    } catch {
      // Storage full/blocked: state stays in memory for the session.
    }
  };

  const log = (next: CollaborationState, kind: ActivityEvent['kind'], detail: string) =>
    save({
      ...next,
      activity: appendActivity(next.activity, {
        kind,
        authorId: author.id,
        authorName: author.name,
        detail,
        at: Date.now(),
      }),
    });

  const currentBlockKey = () => {
    const { from } = editor.state.selection;
    let index = 0;
    let found = 0;
    editor.state.doc.forEach((node, offset) => {
      if (offset <= from) found = index;
      index += 1;
      void node;
    });
    return lockKey('body', `p${found}`);
  };

  const toggleLock = () => {
    const key = currentBlockKey();
    const held = state.locks.some((l) => l.key === key && l.authorId === author.id);
    if (held) {
      connectionRef.current?.unlock(key);
      log({ ...state, locks: releaseLock(state.locks, key, author.id) }, 'lock', key);
      return;
    }
    const result = acquireLock(state.locks, key, author, Date.now());
    if (result.granted) {
      connectionRef.current?.lock(key);
      log({ ...state, locks: result.locks }, 'lock', key);
    }
  };

  const toggleCheckout = () => {
    if (state.checkout?.authorId === author.id) {
      log({ ...state, checkout: null }, 'checkout', 'released');
    } else if (!state.checkout) {
      log(
        {
          ...state,
          checkout: { authorId: author.id, authorName: author.name, checkedOutAt: Date.now() },
        },
        'checkout',
        'exclusive',
      );
    }
  };

  const setShare = (share: ShareLink, detail: string) => log({ ...state, share }, 'share', detail);

  return (
    <div className="flex max-h-80 flex-col gap-2 overflow-y-auto border-b border-border p-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium">{t('document.collaboration', 'Collaboration')}</span>
        <span
          role="img"
          aria-label={author.name}
          className="flex size-6 items-center justify-center rounded-full text-mini font-semibold text-white"
          style={{ background: author.colour }}
        >
          {author.name.slice(0, 2).toUpperCase()}
        </span>
        <Input
          value={authorDraft ?? state.authorName}
          onChange={(event) => setAuthorDraft(event.target.value)}
          onBlur={() => {
            if (authorDraft !== null && authorDraft !== state.authorName)
              save({ ...state, authorName: authorDraft });
            setAuthorDraft(null);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
          }}
          placeholder={t('document.collabYourName', 'Your name')}
          className="h-7 w-36 text-xs"
        />
        <span className="text-xs text-muted-foreground">
          {flags.length
            ? flags.map((f) => f.label).join(', ')
            : t('document.collabOnlyYou', 'Only you here')}
        </span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          onClick={toggleLock}
        >
          {t('document.collabLockParagraph', 'Lock paragraph')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          onClick={toggleCheckout}
          disabled={!editable}
        >
          {state.checkout
            ? t('document.collabCheckIn', 'Check in')
            : t('document.collabCheckOut', 'Check out (exclusive)')}
        </Button>
        <label className="flex items-center gap-1 text-xs">
          <input
            type="checkbox"
            checked={state.offline}
            onChange={(event) => save({ ...state, offline: event.target.checked })}
          />
          {t('document.collabOfflineQueue', 'Queue edits offline')}
        </label>
        <Button
          variant="plain"
          size="none"
          type="button"
          aria-label={t('document.collabClose', 'Close collaboration')}
          className="ms-auto cursor-pointer"
          onClick={onClose}
        >
          <HoverAnimatedIcon icon={XIcon} className="size-4" />
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs">{t('document.collabShareLink', 'Share link')}</span>
        <select
          aria-label={t('document.collabShareRole', 'Link permission')}
          value={state.share.role}
          onChange={(event) =>
            setShare({ ...state.share, role: event.target.value as ShareRole }, event.target.value)
          }
          className="h-7 rounded border border-border bg-transparent text-xs"
        >
          <option value="view">{t('document.collabRoleView', 'Can view')}</option>
          <option value="comment">{t('document.collabRoleComment', 'Can comment')}</option>
          <option value="edit">{t('document.collabRoleEdit', 'Can edit')}</option>
        </select>
        <DatePicker
          label={t('document.collabShareExpiry', 'Link expiry')}
          placeholder={t('document.collabShareExpiry', 'Link expiry')}
          value={
            state.share.expiresAt ? new Date(state.share.expiresAt).toISOString().slice(0, 10) : ''
          }
          onChange={(next) =>
            setShare(
              {
                ...state.share,
                expiresAt: next ? Date.parse(next) : null,
              },
              'expiry',
            )
          }
          className="h-7 w-40 text-xs"
        />
        <Input
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder={t('document.collabSharePassword', 'Link password')}
          className="h-7 w-36 text-xs"
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          onClick={() =>
            setShare(
              { ...state.share, passwordVerifier: password ? `set:${password.length}` : null },
              'password',
            )
          }
        >
          {t('document.collabSetPassword', 'Set password')}
        </Button>
        <label className="flex items-center gap-1 text-xs">
          <input
            type="checkbox"
            checked={state.share.guestAllowed}
            onChange={(event) =>
              setShare({ ...state.share, guestAllowed: event.target.checked }, 'guest')
            }
          />
          {t('document.collabGuestAllowed', 'Guest access')}
        </label>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          onClick={() => {
            void navigator.clipboard
              .writeText(window.location.href)
              .then(() => toast.success(t('document.collabLinkCopied', 'Document link copied')))
              .catch(() => toast.error(t('document.collabLinkCopyFailed', 'Could not copy link')));
          }}
        >
          {t('document.collabCopyLink', 'Copy link')}
        </Button>
        <span className="text-xs text-muted-foreground">
          {t(
            `document.collabLinkStatus.${shareLinkStatus(state.share, now)}`,
            shareLinkStatus(state.share, now),
          )}
        </span>
      </div>
      <p className="text-xs text-muted-foreground">
        {transportStatus === 'live'
          ? t('document.collabLive', 'Live — presence and edits sync with collaborators')
          : transportStatus === 'off'
            ? t('document.collabLocalOnly', 'Local only — live transport is off in Preferences')
            : transportStatus === 'offline'
              ? t('document.collabOffline', 'Offline — reconnecting; edits queue on this device')
              : t('document.collabConnecting', 'Connecting to collaborators…')}
      </p>
      {state.activity.length ? (
        <ul className="flex flex-col gap-0.5">
          {activityFor(state.activity)
            .slice(0, 8)
            .map((event) => (
              <li
                key={`${event.at}-${event.kind}-${event.detail}`}
                className="text-xs text-muted-foreground"
              >
                {new Date(event.at).toLocaleTimeString(getAccountLocale().locale, {
                  timeZone: getAccountLocale().timeZone,
                })}{' '}
                · {event.authorName} · {event.kind}
                {event.detail ? ` · ${event.detail}` : ''}
              </li>
            ))}
        </ul>
      ) : (
        <span className="text-xs text-muted-foreground">
          {t('document.collabNoActivity', 'No collaboration activity yet')}
        </span>
      )}
    </div>
  );
}
