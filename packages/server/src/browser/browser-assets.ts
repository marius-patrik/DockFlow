export const ASSET_FILES: Record<string, { file: string; type: string }> = {
  // Bundled build: the rewriter wasm is embedded and setWasm() runs
  // synchronously at load in every context (SW, proxied page, proxied
  // worker). The plain dist/scramjet.js requires a manual setWasm()
  // per context; only the SW did it, so page-side JS rewriting failed
  // with "rewriter wasm not found (was setWasm called?)".
  'scramjet.js': {
    file: 'node_modules/@mercuryworkshop/scramjet/dist/scramjet_bundled.js',
    type: 'text/javascript; charset=utf-8',
  },
  'scramjet.wasm': {
    file: 'node_modules/@mercuryworkshop/scramjet/dist/scramjet.wasm',
    type: 'application/wasm',
  },
  'eruda.js': { file: 'node_modules/eruda/eruda.js', type: 'text/javascript; charset=utf-8' },
};
