import { EdgeAreaEmptyHint } from '@/components/EdgeAreaEmptyHint';
import { openPanelInSecondary, openPanelInSecondarySidebar } from '@/lib/layout';
import { useAppStore } from '@/store/app-store';

export function SecondaryEmptyHints() {
  const panelOpen = useAppStore((state) => state.secondaryOpen);
  const panelEmpty = useAppStore((state) => state.secondaryEmpty);
  const panelLocation = useAppStore((state) => state.secondaryLocation);
  const panelSize = useAppStore((state) => state.secondarySize);
  const sidebarOpen = useAppStore((state) => state.secondarySidebarOpen);
  const sidebarEmpty = useAppStore((state) => state.secondarySidebarEmpty);
  const sidebarSide = useAppStore((state) => state.secondarySidebarSide);
  const sidebarSize = useAppStore((state) => state.secondarySidebarSize);
  return (
    <>
      <EdgeAreaEmptyHint
        nameKey="secondaryPanel"
        open={panelOpen}
        empty={panelEmpty}
        location={panelLocation}
        size={panelSize}
        onOpenPanel={openPanelInSecondary}
      />
      <EdgeAreaEmptyHint
        nameKey="secondarySidebar"
        open={sidebarOpen}
        empty={sidebarEmpty}
        location={sidebarSide}
        size={sidebarSize}
        onOpenPanel={openPanelInSecondarySidebar}
      />
    </>
  );
}
