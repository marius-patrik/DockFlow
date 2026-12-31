import { esc, type SampleImage } from '@dockflow/lib/image/image-presets/part-03';

/** Procedural SVG for a sample image; the server rasterises it with
 * sharp into a real document. Deterministic (seeded stars). */
export function sampleSvg(sample: SampleImage): string {
  const { width: w, height: h } = sample;
  const head = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`;
  switch (sample.kind) {
    case 'landscape':
      return `${head}<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b1055"/><stop offset="0.55" stop-color="#7597de"/><stop offset="0.8" stop-color="#f28c4b"/><stop offset="1" stop-color="#ffd194"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#sky)"/><circle cx="${w * 0.72}" cy="${h * 0.62}" r="${h * 0.11}" fill="#fff3b0"/><polygon points="0,${h} ${w * 0.3},${h * 0.55} ${w * 0.55},${h}" fill="#34495e"/><polygon points="${w * 0.35},${h} ${w * 0.68},${h * 0.48} ${w},${h}" fill="#22303f"/><rect y="${h * 0.88}" width="${w}" height="${h * 0.12}" fill="#16222e"/></svg>`;
    case 'colour-chart': {
      const colours = [
        '#735244',
        '#c29682',
        '#627a9d',
        '#576c43',
        '#8580b1',
        '#67bdaa',
        '#d67e2c',
        '#505fa6',
        '#c15a63',
        '#5e3c6c',
        '#9dbc40',
        '#e0a32e',
        '#383d96',
        '#469449',
        '#af363c',
        '#e7c71f',
        '#bb5695',
        '#0885a1',
        '#f3f3f2',
        '#c8c8c8',
        '#a0a0a0',
        '#787878',
        '#555555',
        '#343434',
      ];
      const cells = colours
        .map((c, i) => {
          const x = (i % 6) * (w / 6);
          const y = Math.floor(i / 6) * (h / 4);
          return `<rect x="${x + 8}" y="${y + 8}" width="${w / 6 - 16}" height="${h / 4 - 16}" fill="${c}"/>`;
        })
        .join('');
      return `${head}<rect width="${w}" height="${h}" fill="#222222"/>${cells}</svg>`;
    }
    case 'portrait':
      return `${head}<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9c7b8"/><stop offset="1" stop-color="#8a6f5c"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#bg)"/><circle cx="${w / 2}" cy="${h * 0.38}" r="${w * 0.2}" fill="#c68642"/><path d="M ${w * 0.18} ${h} C ${w * 0.22} ${h * 0.68} ${w * 0.38} ${h * 0.6} ${w / 2} ${h * 0.6} C ${w * 0.62} ${h * 0.6} ${w * 0.78} ${h * 0.68} ${w * 0.82} ${h} Z" fill="#4a3b52"/><circle cx="${w * 0.44}" cy="${h * 0.36}" r="${w * 0.018}" fill="#2b2118"/><circle cx="${w * 0.56}" cy="${h * 0.36}" r="${w * 0.018}" fill="#2b2118"/><path d="M ${w * 0.44} ${h * 0.47} Q ${w / 2} ${h * 0.51} ${w * 0.56} ${h * 0.47}" stroke="#8a4b3a" stroke-width="${w * 0.012}" fill="none" stroke-linecap="round"/></svg>`;
    case 'transparency': {
      let cells = '';
      const step = w / 10;
      for (let y = 0; y < 10; y++)
        for (let x = 0; x < 10; x++)
          if ((x + y) % 2 === 0)
            cells += `<rect x="${x * step}" y="${y * step}" width="${step}" height="${step}" fill="#c8c8c8"/>`;
      return `${head}<rect width="${w}" height="${h}" fill="#ffffff"/>${cells}<circle cx="${w * 0.35}" cy="${h * 0.4}" r="${w * 0.2}" fill="#e74c3c" fill-opacity="0.75"/><rect x="${w * 0.5}" y="${h * 0.5}" width="${w * 0.35}" height="${h * 0.3}" fill="#2471a3" fill-opacity="0.6"/></svg>`;
    }
    case 'type':
      return `${head}<rect width="${w}" height="${h}" fill="#fdfdf8"/><text x="80" y="220" font-family="sans-serif" font-size="150" font-weight="bold" fill="#1a1a2e">Aa Ee Gg Qq</text><text x="80" y="400" font-family="sans-serif" font-size="90" fill="#333333">ľščťžýáíé ĽŠČŤŽÝÁÍÉ</text><text x="80" y="540" font-family="serif" font-size="72" fill="#555555">Příliš žluťoučký kůň</text><text x="80" y="680" font-family="sans-serif" font-size="48" fill="#777777">${esc(sample.description)}</text></svg>`;
    case 'night': {
      let stars = '';
      let seed = 42;
      const rand = () => {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        return seed / 2147483648;
      };
      for (let i = 0; i < 400; i++)
        stars += `<circle cx="${(rand() * w).toFixed(1)}" cy="${(rand() * h * 0.85).toFixed(1)}" r="${(rand() * 2 + 0.6).toFixed(1)}" fill="#ffffff" fill-opacity="${(0.4 + rand() * 0.6).toFixed(2)}"/>`;
      return `${head}<defs><linearGradient id="n" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#050510"/><stop offset="1" stop-color="#1b2a4a"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#n)"/>${stars}<circle cx="${w * 0.8}" cy="${h * 0.2}" r="${h * 0.07}" fill="#f5f3ce"/><polygon points="0,${h} ${w * 0.4},${h * 0.72} ${w * 0.7},${h} ${w},${h * 0.8} ${w},${h}" fill="#0a0f1e"/></svg>`;
    }
  }
}

export interface Tutorial {
  id: string;
  title: string;
  level: 'beginner' | 'intermediate' | 'advanced';
  sampleId: string | null;
  steps: string[];
  /** in-app steps are available; downloadable tutorial files are not bundled */
  fileStatus: 'in-app' | 'not-bundled';
}

export const TUTORIALS: Tutorial[] = [
  {
    id: 'tut-first-edit',
    title: 'Your first edit: crop, adjust, export',
    level: 'beginner',
    sampleId: 'sample-landscape',
    steps: [
      'Open the Sample Landscape',
      'Crop to 16:9 with the Crop tool preset',
      'Add a Curves adjustment layer and lift the shadows',
      'Export As JPEG at quality 82',
    ],
    fileStatus: 'in-app',
  },
  {
    id: 'tut-masking',
    title: 'Masking a portrait',
    level: 'intermediate',
    sampleId: 'sample-portrait',
    steps: [
      'Open the Sample Portrait',
      'Select Subject, then refine in Select and Mask',
      'Add a layer mask from the selection',
      'Paint on the mask with a soft brush to clean edges',
    ],
    fileStatus: 'in-app',
  },
  {
    id: 'tut-colour-grade',
    title: 'Colour grading with lookup presets',
    level: 'intermediate',
    sampleId: 'sample-colour-chart',
    steps: [
      'Open the Colour Chart',
      'Apply the Warm Film colour lookup preset',
      'Compare with Cool Shade and Mono Contrast',
      'Check the histogram and gamut warning',
    ],
    fileStatus: 'in-app',
  },
  {
    id: 'tut-actions-batch',
    title: 'Actions and batch export',
    level: 'advanced',
    sampleId: null,
    steps: [
      'Record the Web Resize 1600 action on a document',
      'Run it through Batch Process on a folder',
      'Export the action set as a preset file',
    ],
    fileStatus: 'in-app',
  },
];
