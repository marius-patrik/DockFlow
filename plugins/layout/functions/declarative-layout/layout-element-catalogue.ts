import { panelElementId } from '@dockflow/lib/declarative-layout/panel-element-id';
import { WHOLE_SHELL_ELEMENT_IDS } from '@dockflow/lib/declarative-layout/whole-shell-layout-document';
import { SHELL_ELEMENTS } from '@dockflow/lib/shell-layout';

/**
 * The edit-mode catalogue: every element a layout document may
 * place — shell chrome from the registry, the whole-shell areas,
 * and every panel as `panel:<id>`. One list feeds the palette,
 * diagnostics (known-element set) and the renderer placeholder
 * decision, so they can never drift apart.
 * Contract: .agents/requirements/declarative-layout.md
 */
export interface LayoutCatalogueEntry {
  elementId: string;
  label: string;
  category: 'chrome' | 'area' | 'panel';
}

export function layoutElementCatalogue(
  panelIds: readonly string[],
  panelLabel: (panelId: string) => string = (panelId) => panelId,
): LayoutCatalogueEntry[] {
  return [
    ...SHELL_ELEMENTS.map((element) => ({
      elementId: element.id,
      label: element.label,
      category: 'chrome' as const,
    })),
    ...WHOLE_SHELL_ELEMENT_IDS.map((elementId) => ({
      elementId,
      label: elementId,
      category: 'area' as const,
    })),
    ...panelIds.map((panelId) => ({
      elementId: panelElementId(panelId),
      label: panelLabel(panelId),
      category: 'panel' as const,
    })),
  ];
}
