/** Slice 8: AI — server-side segmentation, neural-filter equivalents,
 * generative fill/expand/remove/upscale, sky replacement, provenance.
 * No new dependencies: deterministic classical-CV + procedural synthesis
 * engines over the existing sharp stack (model registry below pins the
 * engine/version per operation for reproducibility). Hosted-model
 * generative quality (Firefly-class) remains a dependency decision for
 * Patrik; these engines are the local, offline, deterministic baseline
 * behind the same procedures, so swapping in a gateway/local ONNX model
 * later changes the engine, not the API. */

export type { AiModelInfo, NeuralFilterId, SegmentKind } from './image-ai/part-01';
/** Split into declaration parts under ./image-ai/ so no single file is a god-file. */
export {
  AI_MODELS,
  aiRemoveBackground,
  aiSelect,
  aiSkyReplace,
  maskCoverage,
  NEURAL_FILTERS,
  pngOf as aiPngOf,
  promptGuardrail,
  rawOf as aiRawOf,
  seedFromPrompt,
  segmentMask,
  skyPixels,
} from './image-ai/part-01';
export {
  aiGenerativeExpand,
  aiGenerativeFill,
  aiUpscale,
  generativePixels,
  neuralFilterRaw,
  recordProvenance,
} from './image-ai/part-02';
export {
  embedCredentials,
  extractCredentials,
  provenanceManifest,
  verifyProvenance,
} from './image-ai/part-03';
