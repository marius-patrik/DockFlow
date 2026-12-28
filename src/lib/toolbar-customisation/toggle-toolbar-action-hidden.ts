import {
  resolveToolbarCustomisation,
  TOOLBAR_CUSTOMISATION_CAP,
  type ToolbarCustomisation,
} from './resolve-toolbar-customisation';

/** Show a hidden toolbar action again, or hide a visible one. Pure. */
export function toggleToolbarActionHidden(
  current: unknown,
  actionId: string,
): ToolbarCustomisation {
  const customisation = resolveToolbarCustomisation(current);
  if (!actionId) return customisation;
  const hidden = customisation.hidden.includes(actionId)
    ? customisation.hidden.filter((id) => id !== actionId)
    : [...customisation.hidden, actionId].slice(0, TOOLBAR_CUSTOMISATION_CAP);
  return { order: customisation.order, hidden };
}
