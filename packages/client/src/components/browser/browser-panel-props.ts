/** Dockview props for the browser panel (one tab per page). */

export interface BrowserPanelProps {
  params?: { browserId?: string; url?: string; private?: boolean | undefined };
  api?: {
    id: string;
    setTitle: (title: string) => void;
    updateParameters?: (params: Record<string, unknown>) => void;
  };
}
