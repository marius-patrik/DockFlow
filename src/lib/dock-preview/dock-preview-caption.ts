import type { DockPreviewCaptionFact, DockPreviewModel } from './dock-preview-types';

/**
 * Ordered caption facts for the preview readout: the effective
 * configuration in words, so the miniature stays legible. Only facts
 * the placement actually has are emitted (a sidebar has no dock
 * offset; a hidden surface is just its placement).
 */
export function dockPreviewCaption(model: DockPreviewModel): DockPreviewCaptionFact[] {
  const facts: DockPreviewCaptionFact[] = [{ key: 'placement', value: model.placement }];
  if (model.placement === 'dock-floating') {
    facts.push(
      { key: 'position', value: model.dockPosition },
      { key: 'align', value: model.align },
      { key: 'offset', value: `${model.dockOffset}px` },
      { key: 'size', value: `${model.dockSize}px` },
    );
    if (model.magnificationScale > 1) {
      facts.push({ key: 'magnification', value: `${model.magnificationScale.toFixed(2)}×` });
    }
    if (model.autoHide) facts.push({ key: 'autoHide', value: 'on' });
  } else if (model.placement === 'activity-bar') {
    facts.push({ key: 'position', value: model.activityBarSide });
  } else if (
    model.placement === 'activity-bar-top' ||
    model.placement === 'activity-bar-bottom'
  ) {
    facts.push({ key: 'align', value: model.align });
  }
  return facts;
}
