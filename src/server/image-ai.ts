/** Slice 8: AI — server-side segmentation, neural-filter equivalents,
 * generative fill/expand/remove/upscale, sky replacement, provenance.
 * No new dependencies: deterministic classical-CV + procedural synthesis
 * engines over the existing sharp stack (model registry below pins the
 * engine/version per operation for reproducibility). Hosted-model
 * generative quality (Firefly-class) remains a dependency decision for
 * Patrik; these engines are the local, offline, deterministic baseline
 * behind the same procedures, so swapping in a gateway/local ONNX model
 * later changes the engine, not the API. */

/** Split into declaration parts under ./image-ai/ so no single file is a god-file. */
export {
  AI_MODELS,
  seedFromPrompt,
  promptGuardrail,
  segmentMask,
  maskCoverage,
  aiSelect,
  aiRemoveBackground,
  skyPixels,
  aiSkyReplace,
  NEURAL_FILTERS,
} from './image-ai/part-01';
export type { AiModelInfo, SegmentKind, NeuralFilterId } from './image-ai/part-01';
export {
  neuralFilterRaw,
  generativePixels,
  aiGenerativeFill,
  aiGenerativeExpand,
  aiUpscale,
  recordProvenance,
} from './image-ai/part-02';
export {
  provenanceManifest,
  verifyProvenance,
  embedCredentials,
  extractCredentials,
} from './image-ai/part-03';
export { pngOf as aiPngOf, rawOf as aiRawOf } from './image-ai/part-01';
