export function grainLayer(ctx: CanvasRenderingContext2D, colours: string[]) {
  const { width, height } = ctx.canvas;
  const scale = ctx.getTransform().a;
  const layer = ctx.createImageData(width, height);
  const pixels = new Uint32Array(layer.data.buffer);
  const swatch = document.createElement('canvas');
  swatch.width = swatch.height = 1;
  const probe = swatch.getContext('2d', { willReadFrequently: true })!;
  const palette = colours.map((colour) => {
    probe.fillStyle = colour;
    probe.fillRect(0, 0, 1, 1);
    return new Uint32Array(probe.getImageData(0, 0, 1, 1).data.buffer)[0] & 0xffffff;
  });
  function blend(i: number, rgb: number, alpha: number) {
    const a = pixels[i] >>> 24;
    pixels[i] = rgb | ((a + (255 - a) * alpha) << 24);
  }
  return {
    reset() {
      pixels.fill(0);
    },
    dot(x: number, y: number, size: number, colour: number, alpha: number) {
      const px = x * scale,
        py = (y + 16) * scale;
      if (px < 0 || px >= width - 2 || py < 0 || py >= height - 2) return;
      const i = (py | 0) * width + (px | 0);
      const rgb = palette[colour];
      const dx = px - (px | 0),
        dy = py - (py | 0);
      const radius = Math.min(1, size * scale * 0.46);
      const centre = Math.min(1, radius);
      const left = Math.max(0, radius - dx);
      const right = Math.max(0, radius + dx - 1);
      const top = Math.max(0, radius - dy) * alpha;
      const bottom = Math.max(0, radius + dy - 1) * alpha;
      blend(i + width + 1, rgb, centre * alpha);
      if (left) blend(i + width, rgb, left * alpha);
      if (right) blend(i + width + 2, rgb, right * alpha);
      if (top) blend(i + 1, rgb, top);
      if (bottom) blend(i + 2 * width + 1, rgb, bottom);
    },
    paint() {
      ctx.putImageData(layer, 0, 0);
    },
  };
}
