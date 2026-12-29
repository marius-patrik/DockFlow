/**
 * Panel activation history: a capped back/forward stack of panel
 * ids, the general mechanism behind navigate-back/forward commands
 * (VS Code `workbench.action.navigateBack/Forward` alias onto it).
 * Pure state machine — the shell records activations and activates
 * whatever navigation returns.
 */

export interface PanelHistory {
  entries: string[];
  index: number;
}

export const PANEL_HISTORY_CAP = 100;

export function createPanelHistory(): PanelHistory {
  return { entries: [], index: -1 };
}

/** Record an activation; a fresh activation truncates forward entries. */
export function recordPanelActivation(history: PanelHistory, panelId: string | null): PanelHistory {
  if (!panelId || history.entries[history.index] === panelId) return history;
  const entries = [...history.entries.slice(0, history.index + 1), panelId].slice(
    -PANEL_HISTORY_CAP,
  );
  return { entries, index: entries.length - 1 };
}

/** Move the cursor; returns the panel to activate, or null at the ends. */
export function navigatePanelHistory(
  history: PanelHistory,
  direction: -1 | 1,
): { history: PanelHistory; panelId: string | null } {
  const index = history.index + direction;
  if (index < 0 || index >= history.entries.length) return { history, panelId: null };
  return { history: { entries: history.entries, index }, panelId: history.entries[index] ?? null };
}

// Shell-wide singleton: App records, commands navigate.
let shellHistory = createPanelHistory();
let navigating = false;

export function recordShellPanelActivation(panelId: string | null): void {
  if (navigating) {
    navigating = false;
    return;
  }
  shellHistory = recordPanelActivation(shellHistory, panelId);
}

export function navigateShellPanelHistory(direction: -1 | 1): string | null {
  const result = navigatePanelHistory(shellHistory, direction);
  if (!result.panelId) return null;
  shellHistory = result.history;
  navigating = true;
  return result.panelId;
}
