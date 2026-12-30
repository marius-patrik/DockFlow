import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { Button } from '@dockflow/lib/components/ui/button';
import { firstFormErrorFieldId } from '@dockflow/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { RequiredMark } from '@/components/required-mark';
import { Button } from '@/components/ui/button';
import { firstFormErrorFieldId } from '@/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import { type RouterOutputs, useTRPC } from '@/lib/trpc';

type Doc = ImageOutputs['get'];
const labelCls = 'text-caption opacity-70';
const inputCls = 'w-full rounded border bg-transparent px-1 py-0.5 text-xs';

const SELECT_KINDS = ['subject', 'sky', 'background', 'people', 'landscape'] as const;
const NEURAL = [
  'skin-smoothing',
  'jpeg-artifacts',
  'denoise',
  'enhance-detail',
  'colorize',
  'depth-blur',
  'harmonization',
  'landscape-mixer',
  'style-transfer',
  'makeup-transfer',
  'smart-portrait',
  'depth-haze',
  'colour-transfer',
  'photo-restoration',
] as const;
const SKIES = ['blue', 'sunset', 'storm', 'dawn', 'night'] as const;

/** Slice 8 panel section: AI selection, remove background, sky
 * replacement, neural filters, generative fill/expand/remove with
 * variations, upscale, and content-credentials provenance. All pixel
 * work is server-side (image.ai* procedures, auto-MCP). */
export function AiSection({
  doc,
  activeLayer,
  onDone,
}: {
  doc: Doc;
  activeLayer: string | null;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const trpc = getImageHost().useTrpc();
  const trpc = getImageHost().useImageApi();
  const onSuccess = { onSuccess: onDone };
  const aiSelect = useMutation(trpc.image.aiSelect.mutationOptions(onSuccess));
  const removeBg = useMutation(trpc.image.aiRemoveBackground.mutationOptions(onSuccess));
  const skyReplace = useMutation(trpc.image.aiSkyReplace.mutationOptions(onSuccess));
  const neural = useMutation(trpc.image.aiNeuralFilter.mutationOptions(onSuccess));
  const genFill = useMutation(trpc.image.aiGenerativeFill.mutationOptions(onSuccess));
  const providerGenerate = useMutation(trpc.image.aiProviderGenerate.mutationOptions(onSuccess));
  const genExpand = useMutation(trpc.image.aiGenerativeExpand.mutationOptions(onSuccess));
  const selectVariation = useMutation(trpc.image.aiSelectVariation.mutationOptions(onSuccess));
  const upscale = useMutation(trpc.image.aiUpscale.mutationOptions(onSuccess));
  const models = useQuery(trpc.image.aiModels.queryOptions());
  const provenance = useQuery(trpc.image.aiProvenance.queryOptions({ id: doc.id }));
  const [prompt, setPrompt] = useState('sunset sky with clouds');
  const [filter, setFilter] = useState<(typeof NEURAL)[number]>('denoise');
  const [sky, setSky] = useState<(typeof SKIES)[number]>('sunset');
  const [strength, setStrength] = useState(0.7);
  const layer = doc.layers.find((l) => l.id === activeLayer);
  const busy = aiSelect.isPending || neural.isPending || genFill.isPending || genExpand.isPending;
  const [promptSubmitted, setPromptSubmitted] = useState(false);
  const promptErrors = promptSubmitted
    ? validateRequiredText(
        [{ fieldId: 'image-ai-prompt', label: 'Generative prompt', value: prompt }],
        t('formFieldRequired'),
      )
    : [];
  const submitPrompt = (run: () => void) => {
    setPromptSubmitted(true);
    const errors = validateRequiredText(
      [{ fieldId: 'image-ai-prompt', label: 'Generative prompt', value: prompt }],
      t('formFieldRequired'),
    );
    const first = firstFormErrorFieldId(errors);
    if (first) return focusFormField(first);
    run();
  };
  const submitGenFill = () =>
    submitPrompt(() => genFill.mutate({ id: doc.id, prompt, variations: 3, remove: false }));
  const submitGenExpand = () =>
    submitPrompt(() =>
      genExpand.mutate({ id: doc.id, prompt, left: 64, top: 64, right: 64, bottom: 64 }),
    );
  return (
    <div className="space-y-2 border-t pt-2">
      <div className="text-xs font-semibold">AI</div>
      <div className={labelCls}>
        {models.data
          ? models.data.models.map((m) => `${m.id} ${m.version}`).join(' · ')
          : 'Loading models…'}
      </div>
      {models.data ? <div className={labelCls}>{models.data.provider.detail}</div> : null}
      <div>
        <div className={labelCls}>Select</div>
        <div className="flex flex-wrap gap-1">
          {SELECT_KINDS.map((kind) => (
            <Button
              key={kind}
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => aiSelect.mutate({ id: doc.id, kind, refine: 1 })}
            >
              {kind}
            </Button>
          ))}
          <Button
            size="sm"
            variant="outline"
            disabled={busy || !activeLayer}
            onClick={() => activeLayer && removeBg.mutate({ id: doc.id, layerId: activeLayer })}
          >
            Remove background
          </Button>
        </div>
      </div>
      <div className="flex items-end gap-1">
        <label className="flex-1">
          <span className={labelCls}>Sky replacement</span>
          <select
            className={inputCls}
            value={sky}
            onChange={(e) => setSky(e.target.value as (typeof SKIES)[number])}
          >
            {SKIES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <Button
          size="sm"
          disabled={busy}
          onClick={() => skyReplace.mutate({ id: doc.id, preset: sky, foregroundLighting: 0.4 })}
        >
          Replace sky
        </Button>
      </div>
      <div>
        <label>
          <span className={labelCls}>Neural filter</span>
          <select
            className={inputCls}
            value={filter}
            onChange={(e) => setFilter(e.target.value as (typeof NEURAL)[number])}
          >
            {NEURAL.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </label>
        <label className={labelCls}>
          Strength {strength.toFixed(2)}
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={strength}
            onChange={(e) => setStrength(Number(e.target.value))}
            className="w-full"
          />
        </label>
        <Button
          size="sm"
          disabled={busy || !activeLayer}
          onClick={() =>
            activeLayer &&
            neural.mutate({
              id: doc.id,
              layerId: activeLayer,
              filter,
              strength,
              output: 'new-layer',
            })
          }
        >
          Apply neural filter
        </Button>
      </div>
      <div>
        <FormErrorSummary errors={promptErrors} />
        <label htmlFor="image-ai-prompt">
          <span className={labelCls}>
            Generative prompt (fills current selection)
            <RequiredMark />
          </span>
          <input
            id="image-ai-prompt"
            className={inputCls}
            aria-required
            aria-invalid={promptErrors[0] ? true : undefined}
            aria-describedby={promptErrors[0] ? 'image-ai-prompt-error' : undefined}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submitGenFill()}
          />
          {promptErrors[0] ? (
            <span id="image-ai-prompt-error" className="block text-xs text-destructive">
              {promptErrors[0].message}
            </span>
          ) : null}
        </label>
        <div className="mt-1 flex flex-wrap gap-1">
          <Button size="sm" disabled={busy} onClick={submitGenFill}>
            Generative fill
          </Button>
          {models.data?.provider.configured ? (
            <Button
              size="sm"
              variant="outline"
              disabled={busy || providerGenerate.isPending}
              onClick={() => submitPrompt(() => providerGenerate.mutate({ id: doc.id, prompt }))}
            >
              Generate with provider
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() =>
              genFill.mutate({ id: doc.id, prompt: 'remove', variations: 1, remove: true })
            }
          >
            Generative remove
          </Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={submitGenExpand}>
            Expand 64px
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => upscale.mutate({ id: doc.id, factor: 2, enhance: true })}
          >
            Upscale 2×
          </Button>
        </div>
      </div>
      {layer?.generative ? (
        <div>
          <div className={labelCls}>
            Variations — “{layer.generative.prompt}” (seed {layer.generative.seed})
          </div>
          <div className="flex gap-1">
            {layer.generative.variations.map((variation, index) => (
              <Button
                variant="plain"
                size="none"
                key={variation.seed}
                type="button"
                className={
                  index === layer.generative?.variationIndex
                    ? 'rounded border-2 border-primary'
                    : 'rounded border'
                }
                onClick={() => selectVariation.mutate({ id: doc.id, layerId: layer.id, index })}
              >
                <img
                  alt={`Variation ${index + 1}`}
                  className="h-12 w-12 object-cover"
                  src={`data:image/png;base64,${variation.pngBase64}`}
                />
              </Button>
            ))}
          </div>
        </div>
      ) : null}
      <div className={labelCls}>
        Content credentials:{' '}
        {provenance.data
          ? `${provenance.data.manifest.records.length} records${
              provenance.data.manifest.generatedContent ? ', generated content' : ''
            }`
          : '…'}
        {provenance.data?.promptHistory.length
          ? ` · prompts: ${provenance.data.promptHistory.slice(-3).join(' | ')}`
          : ''}
      </div>
    </div>
  );
}
