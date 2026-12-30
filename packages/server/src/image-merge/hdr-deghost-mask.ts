function boxBlur(values: Float32Array, width: number, height: number, radius: number) {
  if (radius < 1) return values;
  const horizontal = new Float32Array(values.length);
  const out = new Float32Array(values.length);
  for (let y = 0; y < height; y++) {
    let sum = 0;
    for (let x = -radius; x <= radius; x++)
      sum += values[y * width + Math.max(0, Math.min(width - 1, x))]!;
    for (let x = 0; x < width; x++) {
      horizontal[y * width + x] = sum / (radius * 2 + 1);
      const leaving = values[y * width + Math.max(0, x - radius)]!;
      const entering = values[y * width + Math.min(width - 1, x + radius + 1)]!;
      sum += entering - leaving;
    }
  }
  for (let x = 0; x < width; x++) {
    let sum = 0;
    for (let y = -radius; y <= radius; y++)
      sum += horizontal[Math.max(0, Math.min(height - 1, y)) * width + x]!;
    for (let y = 0; y < height; y++) {
      out[y * width + x] = sum / (radius * 2 + 1);
      const leaving = horizontal[Math.max(0, y - radius) * width + x]!;
      const entering = horizontal[Math.min(height - 1, y + radius + 1) * width + x]!;
      sum += entering - leaving;
    }
  }
  return out;
}

/**
 * Ghost mask for one bracket frame against the deghost reference.
 * Both inputs are exposure-normalised linear radiance luma, so a static
 * scene agrees in EV terms whatever the bracket gap; a moved object
 * disagrees. Only pixels unclipped in BOTH frames can accuse (a
 * clipped highlight or crushed shadow carries no radiance evidence),
 * the EV deviation ramps through a smoothstep, and the mask is blurred
 * by `radius` so suppression is spatially coherent — no speckled
 * half-ghosts at object edges. Returns 0 (keep) .. 1 (ghost).
 */
export function hdrDeghostMask(
  referenceRadiance: Float32Array,
  frameRadiance: Float32Array,
  referenceEvidence: Float32Array,
  frameEvidence: Float32Array,
  width: number,
  height: number,
  radius = 4,
): Float32Array {
  const raw = new Float32Array(width * height);
  for (let p = 0; p < width * height; p++) {
    if (!referenceEvidence[p] || !frameEvidence[p]) continue;
    const ref = referenceRadiance[p]!;
    const frame = frameRadiance[p]!;
    if (ref <= 1e-6 || frame <= 1e-6) continue;
    const deviationEv = Math.abs(Math.log2(frame / ref));
    // Below ~1/3 EV is noise/quantisation; a full stop of disagreement
    // between two well-exposed frames is a moved object.
    const t = Math.max(0, Math.min(1, (deviationEv - 0.35) / 0.65));
    raw[p] = t * t * (3 - 2 * t);
  }
  const feather = Math.max(0, Math.min(64, Math.round(radius)));
  if (feather === 0) return raw;
  // Blur, then re-gain: the feather spreads suppression past the ghost
  // edge (where the object half-covers pixels) without diluting its core.
  const blurred = boxBlur(boxBlur(raw, width, height, feather), width, height, feather);
  const out = new Float32Array(raw.length);
  for (let p = 0; p < raw.length; p++) out[p] = Math.max(raw[p]!, Math.min(1, blurred[p]! * 2.5));
  return out;
}
