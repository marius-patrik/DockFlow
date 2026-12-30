export function stockSvg(from: string, to: string, motif: string): string {
  const shapes: Record<string, string> = {
    sun: '<circle cx="620" cy="150" r="80" fill="#ffffff" opacity="0.85"/><path d="M0 420 L260 240 L430 380 L600 220 L800 420 L800 500 L0 500 Z" fill="#000000" opacity="0.28"/>',
    waves:
      '<path d="M0 300 Q200 220 400 300 T800 300 L800 500 L0 500 Z" fill="#ffffff" opacity="0.35"/><path d="M0 370 Q200 300 400 370 T800 370 L800 500 L0 500 Z" fill="#000000" opacity="0.22"/>',
    grid: '<g stroke="#ffffff" stroke-opacity="0.4"><path d="M100 0V500M200 0V500M300 0V500M400 0V500M500 0V500M600 0V500M700 0V500M0 100H800M0 200H800M0 300H800M0 400H800"/></g><circle cx="400" cy="250" r="90" fill="#ffffff" opacity="0.8"/>',
    bars: '<g fill="#ffffff" opacity="0.85"><rect x="140" y="300" width="70" height="150"/><rect x="250" y="230" width="70" height="220"/><rect x="360" y="160" width="70" height="290"/><rect x="470" y="90" width="70" height="360"/></g>',
    orbit:
      '<g fill="none" stroke="#ffffff" stroke-opacity="0.6"><circle cx="400" cy="250" r="70"/><circle cx="400" cy="250" r="140"/><circle cx="400" cy="250" r="210"/></g><circle cx="400" cy="250" r="34" fill="#ffffff"/><circle cx="540" cy="250" r="16" fill="#ffffff"/>',
    leaf: '<path d="M400 440 C220 340 200 160 400 60 C600 160 580 340 400 440 Z" fill="#ffffff" opacity="0.75"/><path d="M400 440 L400 90" stroke="#000000" stroke-opacity="0.25" stroke-width="8"/>',
  };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="800" height="500" fill="url(#g)"/>${shapes[motif] ?? shapes.sun}</svg>`;
  return `data:image/svg+xml;base64,${btoa(svg)}`;
}
