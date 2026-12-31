import { mkdir, readFile, rename } from 'node:fs/promises';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { type AssistantPollResult, ID_PATTERN } from './assistant';
import { bridgePaths } from './assistant-bridge-paths';

async function readJsonFile(file: string): Promise<Record<string, unknown> | null> {
  try {
    const parsed: unknown = JSON.parse(await readFile(file, 'utf8'));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch (error) {
    ignoreCaughtError(
      'read json file in assistant',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return null;
  }
}

async function exists(file: string): Promise<boolean> {
  try {
    await readFile(file);
    return true;
  } catch (error) {
    ignoreCaughtError(
      'exists in assistant',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return false;
  }
}

/**
 * Poll outbox/<id>.json. Missing outbox + present inbox = 'waiting'.
 * On done/error the inbox+outbox files move to processed/ (best effort)
 * and later polls keep answering from the processed copy.
 */
export async function pollAssistantMessage(id: string): Promise<AssistantPollResult> {
  if (!ID_PATTERN.test(id)) {
    return { status: 'error', text: `Invalid bridge message id: ${id}` };
  }
  const dirs = bridgePaths();
  const inboxFile = path.join(dirs.inbox, `${id}.json`);
  const outboxFile = path.join(dirs.outbox, `${id}.json`);
  const processedOutbox = path.join(dirs.processed, `${id}.outbox.json`);

  const outbox = (await readJsonFile(outboxFile)) ?? (await readJsonFile(processedOutbox));
  if (!outbox) {
    if (await exists(inboxFile)) return { status: 'waiting' };
    return { status: 'error', text: `Unknown bridge message id: ${id}` };
  }

  const rawStatus = typeof outbox.status === 'string' ? outbox.status : 'done';
  const status: AssistantPollResult['status'] =
    rawStatus === 'working' || rawStatus === 'error' ? rawStatus : 'done';
  const text = typeof outbox.text === 'string' ? outbox.text : undefined;

  if (status === 'done' || status === 'error') {
    // Archive both sides; ignore failures (already moved, races, ...).
    await mkdir(dirs.processed, { recursive: true }).catch(() => {});
    await rename(inboxFile, path.join(dirs.processed, `${id}.inbox.json`)).catch(
      (error: unknown) => {
        ignoreCaughtError(
          'poll assistant message in assistant',
          error,
          'best-effort filesystem bookkeeping; the primary outcome stands',
        );
      },
    );
    await rename(outboxFile, processedOutbox).catch((error: unknown) => {
      ignoreCaughtError(
        'poll assistant message in assistant',
        error,
        'best-effort filesystem bookkeeping; the primary outcome stands',
      );
    });
  }

  return text === undefined ? { status } : { status, text };
}
