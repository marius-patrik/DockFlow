import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { buildFillPayload } from '@/lib/build-fill-payload';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { detectSaveCandidate } from '@/lib/detect-save-candidate';
import { findBrowserFrameByIframe } from '@/lib/find-browser-frame-by-iframe';
import { findBrowserFrameBySource } from '@/lib/find-browser-frame-by-source';
import type { SaveLoginCandidate } from '@/lib/keychain-autofill';
import { bytesToBase64Url, encryptItemPayload } from '@/lib/keychain-crypto';
import { autofillFieldSpecs } from '@/lib/keychain-guidance/autofill-field-specs';
import {
  autofillPromptFor,
  type OpportunityField,
} from '@/lib/keychain-guidance/autofill-prompt-for';
import {
  createPasskeyCredential,
  getPasskeyAssertion,
  isKeychainBridgeMessage,
  KEYCHAIN_HOST_SOURCE,
  type PasskeyCreateRequest,
  type PasskeyGetRequest,
} from '@/lib/keychain-passkey';
import type { DecryptedItem, LoginPayload, PasskeyPayload } from '@/lib/keychain-types';
import { useVaultStore } from '@/lib/keychain-vault';
import { matchHost } from '@/lib/match-host';
import { matchLoginsForHost } from '@/lib/match-logins-for-host';
import { respondToCredentialsRequest } from '@/lib/respond-to-credentials-request';
import { rpIdValidForHost } from '@/lib/rp-id-valid-for-host';
import { sendBrowserCommand } from '@/lib/send-browser-command';
import { useTRPCClient } from '@/lib/trpc';
import { trustedPageUrl } from '@/lib/trusted-page-url';
import { PasskeyConfirmDialog, type PasskeyConfirmRequest } from './passkey-confirm';
import { SaveLoginPrompt } from './save-login-prompt';

/**
 * The one host for every page→vault request (legacy dockflow-keychain
 * postMessages + Browser-panel credentials-request relays). Mounted once
 * in the shell, lazy chunk. Binding contract:
 * .agents/notes/requirements/browser-keychain-trust-boundary.md — source resolves in the
 * browser-frame registry, page identity comes from the panel-known URL,
 * rpId/autofill host validate against that host, the vault is unlocked,
 * and the user confirms every secret release.
 */

type Respond = (ok: boolean, result?: unknown | undefined, error?: string | undefined) => void;

interface PendingPasskey {
  confirm: PasskeyConfirmRequest;
  respond: Respond;
}
interface PendingSave {
  candidate: SaveLoginCandidate;
  respond: Respond;
}
interface PendingAutofill {
  item: DecryptedItem;
  host: string;
  /** Further matching logins beyond the offered one (opportunity prompts). */
  otherCount?: number;
  /** Dismissing an opportunity prompt suppresses this host for the session. */
  dismissHost?: string;
  respond: Respond;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function stringField(record: Record<string, unknown>, key: string, max = 512): string | null {
  const value = record[key];
  return typeof value === 'string' && value.length <= max ? value : null;
}

/** Serialised ArrayBuffer ({__dockflowArrayBuffer:number[]}) → base64url. */
function bufferFieldToBase64Url(value: unknown): string | null {
  const record = asRecord(value);
  const bytes = record?.__dockflowArrayBuffer;
  if (!Array.isArray(bytes) || bytes.length === 0 || bytes.length > 4096) return null;
  if (!bytes.every((byte) => Number.isInteger(byte) && byte >= 0 && byte <= 255)) return null;
  return bytesToBase64Url(new Uint8Array(bytes as number[]));
}

export function KeychainBridgeHost() {
  const { t } = useTranslation();
  const client = useTRPCClient();
  const unlocked = useVaultStore((state) => state.status === 'unlocked' && state.vaultKey !== null);
  const [passkeyPending, setPasskeyPending] = useState<PendingPasskey | null>(null);
  const [savePending, setSavePending] = useState<PendingSave | null>(null);
  const [autofillPending, setAutofillPending] = useState<PendingAutofill | null>(null);
  const busyRef = useRef(false);
  const dismissedAutofillHosts = useRef(new Set<string>());
  busyRef.current = passkeyPending !== null || savePending !== null || autofillPending !== null;

  const persistPayload = useCallback(
    async (item: DecryptedItem, payload: DecryptedItem['payload']) => {
      const { vaultKey: key, epoch } = useVaultStore.getState();
      if (!key) throw new Error('Vault is locked');
      const record = await client.keychain.items.update.mutate({
        id: item.record.id,
        encryptedPayload: encryptItemPayload(key, item.record.id, item.record.type, payload),
      });
      useVaultStore.getState().upsertItem({ record, payload }, epoch);
    },
    [client],
  );

  useEffect(() => {
    /** Shared gate + dispatch. `pageUrl` is the registry URL, never payload. */
    const dispatch = (pageUrl: string, kind: string, request: unknown, respond: Respond) => {
      const page = trustedPageUrl(pageUrl);
      if (!page) return respond(false, undefined, 'Page origin is not trusted');
      const host = page.hostname;
      const origin = page.origin;
      const state = useVaultStore.getState();
      const isUnlocked = state.status === 'unlocked' && state.vaultKey !== null;
      const record = asRecord(request);
      if (!record) return respond(false, undefined, 'Malformed request');
      if (busyRef.current) return respond(false, undefined, 'Another keychain request is open');

      if (kind === 'passkey-create') {
        const rpId = stringField(record, 'rpId', 253) ?? host;
        const challenge = stringField(record, 'challenge', 1024);
        const userHandle = stringField(record, 'userHandle', 1024);
        if (!challenge || userHandle === null) {
          return respond(false, undefined, 'Malformed passkey request');
        }
        if (!rpIdValidForHost(rpId, host)) {
          return respond(false, undefined, 'Relying party does not match this site');
        }
        const createRequest: PasskeyCreateRequest = {
          rpId,
          rpName: stringField(record, 'rpName') ?? rpId,
          userHandle,
          userName: stringField(record, 'userName') ?? '',
          userDisplayName: stringField(record, 'userDisplayName') ?? '',
          challenge,
          origin,
        };
        setPasskeyPending({ confirm: { kind: 'create', origin, request: createRequest }, respond });
        return;
      }

      if (kind === 'passkey-get') {
        const rpId = stringField(record, 'rpId', 253) ?? host;
        const challenge = stringField(record, 'challenge', 1024);
        if (!challenge) return respond(false, undefined, 'Malformed passkey request');
        if (!rpIdValidForHost(rpId, host)) {
          return respond(false, undefined, 'Relying party does not match this site');
        }
        const allowCredentialIds = Array.isArray(record.allowCredentialIds)
          ? record.allowCredentialIds.filter(
              (entry): entry is string => typeof entry === 'string' && entry.length <= 1024,
            )
          : [];
        const getRequest: PasskeyGetRequest = { rpId, challenge, origin, allowCredentialIds };
        const match = state.items.find(
          (item) =>
            item.record.type === 'passkey' &&
            (item.payload as PasskeyPayload).rpId === rpId &&
            (allowCredentialIds.length === 0 ||
              allowCredentialIds.includes((item.payload as PasskeyPayload).credentialId)),
        );
        if (!match && isUnlocked) return respond(false, undefined, 'No passkey for this site');
        setPasskeyPending({
          confirm: {
            kind: 'get',
            origin,
            request: getRequest,
            accountLabel: match
              ? (match.payload as PasskeyPayload).userName || match.record.title
              : rpId,
          },
          respond,
        });
        return;
      }

      if (kind === 'autofill-request') {
        if (!isUnlocked) return respond(false, undefined, 'Vault is locked');
        const itemId = stringField(record, 'itemId', 128);
        if (itemId) {
          const item = state.items.find((entry) => entry.record.id === itemId);
          // Secret release binds to the page host, never to itemId alone.
          if (item?.record.type !== 'login' || matchHost(item.record.urls, host) === 'none') {
            return respond(false, undefined, 'No login for this site');
          }
          setAutofillPending({ item, host, respond });
        } else {
          respond(
            true,
            matchLoginsForHost(state.items, host).map((item) => ({
              id: item.record.id,
              title: item.record.title,
              username: item.record.username,
            })),
          );
        }
        return;
      }

      if (kind === 'save-login') {
        if (!isUnlocked) return respond(false, undefined, 'Vault is locked');
        const username = stringField(record, 'username');
        const password = stringField(record, 'password', 4096);
        if (username === null || !password) {
          return respond(false, undefined, 'Malformed save request');
        }
        const candidate = detectSaveCandidate(state.items, host, username, password);
        if (!candidate) respond(true, { saved: false, reason: 'already-stored' });
        else setSavePending({ candidate, respond });
        return;
      }

      respond(false, undefined, 'Unknown keychain request');
    };

    // Legacy protocol: page postMessages the shell directly.
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (!isKeychainBridgeMessage(event.data)) return;
      const frame = findBrowserFrameBySource(event.source);
      if (!frame) return;
      const { id, kind, request } = event.data;
      const source = event.source as Window;
      dispatch(frame.url, kind, request, (ok, result, error) => {
        source.postMessage(
          { source: KEYCHAIN_HOST_SOURCE, id, ok, result, error },
          { targetOrigin: window.location.origin },
        );
      });
    };

    // Credentials protocol: BrowserPanel relays inject.js requests.
    const onCredentialsRequest = (event: Event) => {
      const detail = (event as CustomEvent).detail as {
        id?: unknown | undefined;
        operation?: unknown;
        options?: unknown | undefined;
        iframe?: HTMLIFrameElement | null;
      } | null;
      if (!detail || typeof detail.id !== 'string') return;
      const frame = findBrowserFrameByIframe(detail.iframe);
      if (!frame) return;
      const id = detail.id;
      const respond: Respond = (ok, result, error) =>
        respondToCredentialsRequest(frame.iframe, id, {
          result: ok ? result : undefined,
          error: ok ? undefined : { name: 'NotAllowedError', message: error ?? 'Denied' },
        });
      const options = asRecord(detail.options) ?? {};
      const publicKey = asRecord(options.publicKey);
      const passwordOptions = asRecord(options.password);
      const credential = asRecord(options.credential);

      if (detail.operation === 'get' && publicKey) {
        const allowCredentials = Array.isArray(publicKey.allowCredentials)
          ? publicKey.allowCredentials
              .map((entry) => bufferFieldToBase64Url(asRecord(entry)?.id))
              .filter((entry): entry is string => entry !== null)
          : [];
        dispatch(
          frame.url,
          'passkey-get',
          {
            rpId: stringField(publicKey, 'rpId', 253) ?? undefined,
            challenge: bufferFieldToBase64Url(publicKey.challenge),
            allowCredentialIds: allowCredentials,
          },
          respond,
        );
      } else if (detail.operation === 'create' && publicKey) {
        const rp = asRecord(publicKey.rp) ?? {};
        const user = asRecord(publicKey.user) ?? {};
        dispatch(
          frame.url,
          'passkey-create',
          {
            rpId: stringField(rp, 'id', 253) ?? undefined,
            rpName: stringField(rp, 'name') ?? undefined,
            userHandle: bufferFieldToBase64Url(user.id),
            userName: stringField(user, 'name') ?? '',
            userDisplayName: stringField(user, 'displayName') ?? '',
            challenge: bufferFieldToBase64Url(publicKey.challenge),
          },
          respond,
        );
      } else if (detail.operation === 'get' && passwordOptions !== null) {
        // Password credential get: release the best host match after confirm.
        const page = trustedPageUrl(frame.url);
        const state = useVaultStore.getState();
        if (!page) return respond(false, undefined, 'Page origin is not trusted');
        if (state.status !== 'unlocked') return respond(false, undefined, 'Vault is locked');
        const [best] = matchLoginsForHost(state.items, page.hostname);
        if (!best) return respond(false, undefined, 'No login for this site');
        if (busyRef.current) return respond(false, undefined, 'Another keychain request is open');
        setAutofillPending({
          item: best,
          host: page.hostname,
          respond: (ok, result, error) => {
            if (!ok) return respond(false, undefined, error);
            const fill = result as ReturnType<typeof buildFillPayload>;
            respond(true, {
              id: fill.username,
              type: 'password',
              name: fill.username,
              password: fill.password,
            });
          },
        });
      } else if (
        (detail.operation === 'create' && passwordOptions) ||
        (detail.operation === 'store' && credential)
      ) {
        const source = passwordOptions ?? credential ?? {};
        dispatch(
          frame.url,
          'save-login',
          {
            username: stringField(source, 'id') ?? stringField(source, 'name') ?? '',
            password: stringField(source, 'password', 4096) ?? '',
          },
          respond,
        );
      } else {
        respond(false, undefined, 'Unsupported credential request');
      }
    };

    // Autofill opportunity: a login field focused in a proxied page.
    // Page identity is the registry URL; the prompt names item + site
    // and only an explicit Fill writes into the page.
    const onAutofillOpportunity = (event: Event) => {
      const detail = (event as CustomEvent).detail as {
        fields?: unknown;
        iframe?: HTMLIFrameElement | null;
      } | null;
      if (!detail || busyRef.current) return;
      const frame = findBrowserFrameByIframe(detail.iframe);
      if (!frame) return;
      const page = trustedPageUrl(frame.url);
      const state = useVaultStore.getState();
      if (!page || state.status !== 'unlocked' || state.vaultKey === null) return;
      const fields: OpportunityField[] = (Array.isArray(detail.fields) ? detail.fields : [])
        .slice(0, 20)
        .map((entry) => {
          const record = asRecord(entry) ?? {};
          return {
            type: stringField(record, 'type', 32) ?? '',
            name: stringField(record, 'name', 128) ?? '',
            id: stringField(record, 'id', 128) ?? '',
            autocomplete: stringField(record, 'autocomplete', 64) ?? '',
          };
        });
      const matches = matchLoginsForHost(state.items, page.hostname);
      const prompt = autofillPromptFor({
        host: page.hostname,
        fields,
        matches: matches.map((item) => ({
          id: item.record.id,
          title: item.record.title,
          username: item.record.username,
        })),
        dismissedHosts: dismissedAutofillHosts.current,
      });
      const item = prompt ? matches.find((entry) => entry.record.id === prompt.item.id) : undefined;
      if (!prompt || !item) return;
      setAutofillPending({
        item,
        host: prompt.host,
        otherCount: prompt.otherCount,
        dismissHost: prompt.host,
        respond: (ok, result) => {
          if (!ok) return;
          const fill = result as ReturnType<typeof buildFillPayload>;
          fireAndForget(
            'autofill credentials in browser page',
            sendBrowserCommand(frame.iframe, 'autofill', {
              fields: autofillFieldSpecs(prompt, fill.username, fill.password),
            }),
          );
        },
      });
    };

    window.addEventListener('message', onMessage);
    window.addEventListener('dockflow:keychain-credentials-request', onCredentialsRequest);
    window.addEventListener('dockflow:keychain-autofill-opportunity', onAutofillOpportunity);
    return () => {
      window.removeEventListener('message', onMessage);
      window.removeEventListener('dockflow:keychain-credentials-request', onCredentialsRequest);
      window.removeEventListener('dockflow:keychain-autofill-opportunity', onAutofillOpportunity);
    };
  }, []);

  const approvePasskey = async () => {
    const pending = passkeyPending;
    const { vaultKey, epoch } = useVaultStore.getState();
    setPasskeyPending(null);
    if (!pending || !vaultKey) {
      pending?.respond(false, undefined, 'Vault is locked');
      return;
    }
    const { confirm, respond } = pending;
    try {
      if (confirm.kind === 'create') {
        const result = await createPasskeyCredential(confirm.request);
        const itemId = crypto.randomUUID();
        const record = await client.keychain.items.create.mutate({
          id: itemId,
          type: 'passkey',
          title: confirm.request.rpName || confirm.request.rpId,
          username: confirm.request.userName,
          urls: [`https://${confirm.request.rpId}`],
          folder: '',
          tags: [],
          favourite: false,
          encryptedPayload: encryptItemPayload(vaultKey, itemId, 'passkey', result.payload),
        });
        useVaultStore.getState().upsertItem({ record, payload: result.payload }, epoch);
        const { payload: _payload, ...publicResult } = result;
        respond(true, publicResult);
      } else {
        const match = useVaultStore
          .getState()
          .items.find(
            (item) =>
              item.record.type === 'passkey' &&
              (item.payload as PasskeyPayload).rpId === confirm.request.rpId &&
              (confirm.request.allowCredentialIds.length === 0 ||
                confirm.request.allowCredentialIds.includes(
                  (item.payload as PasskeyPayload).credentialId,
                )),
          );
        if (!match) throw new Error('No passkey for this site');
        const payload = match.payload as PasskeyPayload;
        const result = await getPasskeyAssertion(payload, confirm.request);
        await persistPayload(match, { ...payload, counter: result.counter });
        respond(true, result);
      }
    } catch (error) {
      respond(false, undefined, error instanceof Error ? error.message : 'Passkey failed');
    }
  };

  const saveFromPrompt = async (candidate: SaveLoginCandidate) => {
    const respond = savePending?.respond;
    setSavePending(null);
    const { vaultKey, epoch } = useVaultStore.getState();
    if (!vaultKey) {
      respond?.(false, undefined, 'Vault is locked');
      return;
    }
    try {
      if (candidate.existingItemId) {
        const existing = useVaultStore
          .getState()
          .items.find((item) => item.record.id === candidate.existingItemId);
        if (existing) {
          await persistPayload(existing, {
            ...(existing.payload as LoginPayload),
            password: candidate.password,
          });
        }
      } else {
        const id = crypto.randomUUID();
        const payload: LoginPayload = { password: candidate.password, notes: '', totp: null };
        const record = await client.keychain.items.create.mutate({
          id,
          type: 'login',
          title: candidate.host,
          username: candidate.username,
          urls: [`https://${candidate.host}`],
          folder: '',
          tags: [],
          favourite: false,
          encryptedPayload: encryptItemPayload(vaultKey, id, 'login', payload),
        });
        useVaultStore.getState().upsertItem({ record, payload }, epoch);
      }
      respond?.(true, { saved: true });
    } catch (error) {
      respond?.(false, undefined, error instanceof Error ? error.message : 'Save failed');
    }
  };

  return (
    <>
      <PasskeyConfirmDialog
        pending={passkeyPending?.confirm ?? null}
        vaultUnlocked={unlocked}
        onApprove={() => void approvePasskey()}
        onDeny={() => {
          passkeyPending?.respond(false, undefined, 'User denied the request');
          setPasskeyPending(null);
        }}
      />
      <SaveLoginPrompt
        candidate={savePending?.candidate ?? null}
        onSave={(candidate) => void saveFromPrompt(candidate)}
        onDismiss={() => {
          savePending?.respond(true, { saved: false, reason: 'dismissed' });
          setSavePending(null);
        }}
      />
      <AlertDialog
        open={autofillPending !== null}
        onOpenChange={(open) => {
          if (!open && autofillPending) {
            if (autofillPending.dismissHost)
              dismissedAutofillHosts.current.add(autofillPending.dismissHost);
            autofillPending.respond(false, undefined, 'User denied the request');
            setAutofillPending(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('keychain.autofill.confirmTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                autofillPending?.otherCount
                  ? 'keychain.autofill.confirmDescriptionMore'
                  : 'keychain.autofill.confirmDescription',
                {
                  title: autofillPending?.item.record.title ?? '',
                  username: autofillPending?.item.record.username ?? '',
                  host: autofillPending?.host ?? '',
                  count: autofillPending?.otherCount ?? 0,
                },
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              {t('keychain.dontFill', { defaultValue: "Don't fill" })}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (autofillPending) {
                  autofillPending.respond(true, buildFillPayload(autofillPending.item));
                  setAutofillPending(null);
                }
              }}
            >
              {t('keychain.autofill.confirmAction')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
