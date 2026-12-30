import { linearToHex } from './linear-to-hex';
import type { BlenderMaterial } from './scene-types';

/** Deterministic preview thumbnail (sphere/cube/hair/cloth):
 * radial shading from base colour, roughness highlight size,
 * metallic tint, emission glow, alpha checker. */
export function materialPreviewSvg(material: BlenderMaterial, size = 160): string {
  const p = material.principled;
  const base = linearToHex(p.baseColor);
  const emission = linearToHex(p.emissionColor);
  const glow = Math.min(1, p.emissionStrength / 5) * Math.max(...p.emissionColor);
  const highlight = 12 + (1 - p.roughness) * 30;
  const id = `m${Math.abs([...material.id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7))}`;
  const shape =
    material.preview === 'cube'
      ? `<rect x="28" y="28" width="104" height="104" rx="6" fill="url(#${id})"/>`
      : material.preview === 'cloth'
        ? `<path d="M20 110 Q55 55 80 95 T140 70 L140 135 L20 135 Z" fill="url(#${id})"/>`
        : material.preview === 'hair'
          ? Array.from({ length: 24 }, (_, i) => {
              const x = 30 + i * 4.4;
              return `<path d="M${x} 25 Q${x + 14} 80 ${x - 4} 138" stroke="${base}" stroke-width="3" fill="none" opacity="${0.45 + (i % 5) * 0.11}"/>`;
            }).join('')
          : `<circle cx="80" cy="80" r="56" fill="url(#${id})"/>`;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 160 160">`,
    `<defs><radialGradient id="${id}" cx="35%" cy="30%" r="80%">`,
    `<stop offset="0%" stop-color="#ffffff" stop-opacity="${0.25 + (1 - p.roughness) * 0.55}"/>`,
    `<stop offset="${highlight}%" stop-color="${base}"/>`,
    `<stop offset="100%" stop-color="#000000" stop-opacity="0.55"/>`,
    `</radialGradient></defs>`,
    `<rect width="160" height="160" fill="#888" opacity="0.18"/>`,
    glow > 0.02
      ? `<circle cx="80" cy="80" r="66" fill="${emission}" opacity="${glow * 0.45}"/>`
      : '',
    `<g opacity="${Math.max(0.08, p.alpha * (1 - p.transmissionWeight * 0.55))}">${shape}</g>`,
    p.coatWeight > 0
      ? `<ellipse cx="58" cy="48" rx="26" ry="14" fill="#fff" opacity="${p.coatWeight * 0.35}"/>`
      : '',
    `</svg>`,
  ].join('');
}
