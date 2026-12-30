import { objectGeometry } from './object-geometry';
import { COMPRESSION_RATIO } from './performance';
import type { BlenderPerformance, BlenderSceneDocument } from './scene-types';

export function streamingPlan(document: BlenderSceneDocument, state: BlenderPerformance) {
  const ratio = COMPRESSION_RATIO[state.streaming.compression] ?? 1;
  const chunkBytes = state.streaming.chunkSizeKb * 1024;
  const objects = (document.objects ?? []).map((object) => {
    const geo = objectGeometry(object);
    const compressed = Math.round(geo.bytes * ratio);
    return {
      id: object.id,
      name: object.name,
      bytes: geo.bytes,
      compressedBytes: compressed,
      chunks: geo.bytes === 0 ? 0 : Math.ceil(compressed / chunkBytes),
      proxyBytes: state.streaming.lodEnabled
        ? Math.round(geo.bytes * state.streaming.proxyRatio)
        : geo.bytes,
    };
  });
  const totalBytes = objects.reduce((sum, o) => sum + o.bytes, 0);
  const compressedBytes = objects.reduce((sum, o) => sum + o.compressedBytes, 0);
  const lodBands = state.streaming.lodDistances.map((distance, i) => ({
    fromDistance: distance,
    ratio: state.streaming.lodEnabled ? state.streaming.proxyRatio ** (i + 1) : 1,
    bytes: Math.round(
      totalBytes * (state.streaming.lodEnabled ? state.streaming.proxyRatio ** (i + 1) : 1),
    ),
  }));
  return {
    compression: state.streaming.compression,
    chunkSizeKb: state.streaming.chunkSizeKb,
    lodEnabled: state.streaming.lodEnabled,
    objects,
    totalBytes,
    compressedBytes,
    totalChunks: objects.reduce((sum, o) => sum + o.chunks, 0),
    lodBands,
  };
}
