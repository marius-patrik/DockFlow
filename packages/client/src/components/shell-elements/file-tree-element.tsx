import { SidebarSection } from '@/components/SidebarSection';

/**
 * Sidebar lower section (element id stays 'file-tree' so stored shell
 * layouts and the collapsed-rail hiding rules keep working): header is
 * a dropdown switching Files / Source Control / GitHub / Outline /
 * Search — see SidebarSection.
 */
export function FileTreeElement() {
  return <SidebarSection />;
}
