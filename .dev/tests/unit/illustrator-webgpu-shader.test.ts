import { describe, expect, test } from 'bun:test';
import { SHADER } from '@dockflow/plugin-vector/components/illustrator/webgpu-renderer/part-02';

/**
 * WGSL reserved words (W3C WGSL §16.2): a module must not contain one
 * as an identifier — Tint rejects e.g. `let meta = …` at shader-compile
 * time in the browser console, with no build-time signal. Guard the
 * illustrator shader against the full list.
 */
const WGSL_RESERVED = new Set(
  (
    'NULL Self abstract active alignas alignof as asm asm_fragment async attribute auto await ' +
    'become binding_array cast catch class co_await co_return co_yield coherent column_major ' +
    'common compile compile_fragment concept const_cast consteval constexpr constinit crate ' +
    'debugger decltype delete demote demote_to_helper do dynamic_cast enum explicit export ' +
    'extends extern external fallthrough filter final finally friend from fxgroup get goto ' +
    'groupshared highp impl implements import inline instanceof interface layout lowp macro ' +
    'macro_rules match mediump meta mod module move mut mutable namespace new nil noexcept ' +
    'noinline nointerpolation non_coherent noncoherent noperspective null nullptr of operator ' +
    'package packoffset partition pass patch pixelfragment precise precision premerge priv ' +
    'protected pub public readonly ref regardless register reinterpret_cast require resource ' +
    'restrict self set shared sizeof smooth snorm static static_assert static_cast std ' +
    'subroutine super target template this thread_local throw trait try type typedef typeid ' +
    'typename typeof union unless unorm unsafe unsized use using varying virtual volatile wgsl ' +
    'where with writeonly yield'
  ).split(' '),
);

describe('illustrator WebGPU shader', () => {
  test('contains no WGSL reserved word as an identifier', () => {
    const code = SHADER.replace(/\/\/[^\n]*/g, '');
    const identifiers = code.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? [];
    const reserved = [...new Set(identifiers.filter((id) => WGSL_RESERVED.has(id)))];
    expect(reserved).toEqual([]);
  });

  test('mask loop reads edge metadata through a non-reserved local', () => {
    expect(SHADER).toContain('let edgeInfo = edgeMeta[start + i];');
    expect(SHADER.match(/\blet \w+/g)?.filter((d) => d === 'let meta')).toEqual([]);
  });
});
