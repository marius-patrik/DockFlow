import type { ToolbarAction } from '@dockflow/lib/toolbar';
import { applyEffectToSelection } from '../../functions/illustrator/apply-effect-to-selection';
import {
  defaultEffect,
  EFFECT_CATALOG,
  EFFECT_LABELS,
} from '../../functions/illustrator/effect-catalog';
import type { EffectMenuContext } from './effects-menus';

/** Effect menu: the live-effect catalogue (parity §17). */
export function buildEffectMenuItem(ctx: EffectMenuContext): ToolbarAction {
  const { doc, selection, commit, setSidebarTab, setStatus } = ctx;
  return {
    id: 'illustrator.effect-menu',
    label: 'Effect',
    submenu: EFFECT_CATALOG.map((group) => ({
      id: `illustrator.effect-group-${group.group.toLowerCase().replace(/[^a-z]+/g, '-')}`,
      label: group.group,
      submenu: group.kinds.map((kind) => ({
        id: `illustrator.effect-${kind}`,
        label: EFFECT_LABELS[kind],
        onSelect: () => {
          if (selection.length) {
            commit(
              applyEffectToSelection(
                doc,
                selection.map((n) => n.id),
                defaultEffect(kind),
              ),
            );
            setSidebarTab('effects');
            setStatus(`Applied ${EFFECT_LABELS[kind]}`);
          } else {
            setStatus('Select artwork to apply an effect');
          }
        },
      })),
    })),
  };
}
