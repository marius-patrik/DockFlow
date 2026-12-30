export interface DiagnosticsInput {
  userAgent: string;
  language: string;
  online: boolean;
  viewportWidth: number;
  viewportHeight: number;
  activePanelId: string | null;
  openPanelCount: number;
  note?: string;
}

export interface DiagnosticsBundle {
  app: 'dockflow';
  version: string;
  generatedAt: string;
  userAgent: string;
  language: string;
  online: boolean;
  viewport: { width: number; height: number };
  activePanelId: string | null;
  openPanelCount: number;
  note: string;
}
