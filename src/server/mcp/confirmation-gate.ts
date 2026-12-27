import { createHash, randomUUID } from 'node:crypto';
import type { ConfirmationRequired } from './types';

const TTL_MS = 5 * 60 * 1000;

interface PendingConfirmation {
  userId: string;
  toolName: string;
  inputHash: string;
  expiresAt: number;
}

function hashInput(input: unknown): string {
  return createHash('sha256')
    .update(JSON.stringify(input ?? null))
    .digest('hex');
}

/**
 * Two-step confirmation for gated tools: issue a single-use token bound
 * to (user, tool, exact input); redeeming requires the identical call.
 */
export class ConfirmationGate {
  private pending = new Map<string, PendingConfirmation>();

  issue(userId: string, toolName: string, summary: string, input: unknown): ConfirmationRequired {
    this.sweep();
    const confirmToken = randomUUID();
    const expiresAt = Date.now() + TTL_MS;
    this.pending.set(confirmToken, {
      userId,
      toolName,
      inputHash: hashInput(input),
      expiresAt,
    });
    return {
      confirmationRequired: true,
      confirmToken,
      summary,
      expiresAt: new Date(expiresAt).toISOString(),
    };
  }

  /** True (and consumes the token) only for the identical bound call. */
  redeem(userId: string, toolName: string, input: unknown, token: string): boolean {
    const entry = this.pending.get(token);
    if (!entry) return false;
    this.pending.delete(token);
    return (
      entry.expiresAt > Date.now() &&
      entry.userId === userId &&
      entry.toolName === toolName &&
      entry.inputHash === hashInput(input)
    );
  }

  private sweep(): void {
    const now = Date.now();
    for (const [token, entry] of this.pending) {
      if (entry.expiresAt <= now) this.pending.delete(token);
    }
  }
}

export const confirmationGate = new ConfirmationGate();
