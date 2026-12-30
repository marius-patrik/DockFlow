export function showCatalogue() {
  return {
    types: ['speaker', 'individual', 'kiosk'],
    slidesModes: ['all', 'range', 'custom'],
    advanceModes: ['manual', 'timings'],
    captionPositions: ['bottom', 'top', 'below'],
    captionFontSizes: ['small', 'medium', 'large'],
    resolutions: ['auto', '1920x1080', '1280x720', '1024x768'],
    pointerTools: ['arrow', 'pen', 'highlighter', 'laser', 'eraser'],
  };
}
