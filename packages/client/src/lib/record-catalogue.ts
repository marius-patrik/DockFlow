export function recordCatalogue() {
  return {
    qualities: ['1080p', '720p', '480p'],
    formats: ['mp4', 'wmv', 'webm'],
    cameoCorners: ['bottomRight', 'bottomLeft', 'topRight', 'topLeft'],
    strokeTools: ['pen', 'highlighter', 'laser'],
    resolutions: { '1080p': [1920, 1080], '720p': [1280, 720], '480p': [854, 480] },
  };
}
