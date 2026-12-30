import { describe, expect, test } from 'bun:test';
import { defaultSceneDocument } from '../../../packages/client/src/lib/blender/scene-types';
import {
  consoleCompletions,
  evaluateDriverFunction,
  findReplaceScript,
  fireScriptHandler,
  highlightScript,
  nodeWrangler,
  normalizeScripting,
  runAutoRunTexts,
  runConsoleLine,
  runScriptText,
  SCRIPTING_CATALOGUE,
  scriptTemplate,
  searchAddons,
  searchApiDocs,
  tickScriptTimers,
  validateManifest,
} from '../../../packages/client/src/lib/blender/scripting';
import { applyScriptingOperator } from '../../../packages/client/src/lib/blender/scripting-operators';

function docWithScript(source: string) {
  const document = defaultSceneDocument();
  const scripting = normalizeScripting(document);
  scripting.texts = [
    {
      id: 'main',
      name: 'main.py',
      source,
      autoRun: false,
      trusted: true,
      registered: false,
    },
  ];
  scripting.activeTextId = 'main';
  return document;
}

describe('blender scripting', () => {
  test('normalize repairs junk and seeds bundled add-ons', () => {
    const document = defaultSceneDocument();
    document.scripting = {
      texts: [{ id: 'a', source: 42 }],
      limits: { maxSteps: 1, timeoutMs: 999999 },
      addons: [],
    } as never;
    const scripting = normalizeScripting(document);
    expect(scripting.texts[0]?.source).toBe('');
    expect(scripting.limits.maxSteps).toBe(1000);
    expect(scripting.limits.timeoutMs).toBe(60000);
    expect(scripting.addons.map((addon) => addon.id)).toEqual([
      'rigify',
      'node_wrangler',
      'loop_tools',
      'bool_tool',
      'extra_objects',
      'extra_curves',
      'sapling_tree_gen',
      'ant_landscape',
      'ivy_gen',
      'cell_fracture',
      'real_snow',
      'dynamic_sky',
      'sun_position',
      'measure_it',
      'print_3d_toolbox',
      'import_images_as_planes',
      'copy_attributes',
      'edit_mesh_tools',
      'modifier_tools',
      'copy_global_transform',
      'corrective_shape_keys',
      'simplify_fcurves',
      'turnaround_camera',
      'stored_views',
      'screencast_keys',
      'material_library',
      'light_manager',
    ]);
    expect(scripting.addons.some((addon) => addon.id === 'rigify')).toBe(true);
    expect(SCRIPTING_CATALOGUE.operators.length).toBe(21);
  });

  test('interpreter runs python subset with bpy facade mutations', () => {
    const document = docWithScript(
      [
        'import bpy',
        'total = 0',
        'for i in range(5):',
        '    total += i * i',
        'cube = bpy.data.objects["Cube"]',
        'cube.location = (1, 2, 3)',
        'cube["hp"] = total',
        'bpy.ops.mesh.primitive_uv_sphere_add(location=(0, 0, 5), radius=2)',
        'print(total, cube.name, cube["hp"], len(bpy.data.objects))',
      ].join('\n'),
    );
    const outcome = runScriptText(document, 'main');
    expect(outcome.error).toBe('');
    expect(outcome.output[0]).toContain('30 Cube 30 4');
    expect(document.objects[0]?.transform.position).toEqual([1, 2, 3]);
    expect(document.objects.some((object) => object.name === 'Sphere')).toBe(true);
    expect(normalizeScripting(document).customProperties.cube?.hp).toBe(30);
  });

  test('sandbox blocks imports, caps steps and output', () => {
    const blocked = runScriptText(docWithScript('import os\nprint(os.getcwd())'), 'main');
    expect(blocked.error).toContain('allowlist');
    const loop = runScriptText(docWithScript('while True:\n    pass'), 'main');
    expect(loop.error).toContain('step limit');
    const noisy = docWithScript('for i in range(10000):\n    print(i)');
    normalizeScripting(noisy).limits.maxOutputLines = 10;
    expect(runScriptText(noisy, 'main').error).toContain('output limit');
    const escapeAttempt = runScriptText(docWithScript('print(__import__("os"))'), 'main');
    expect(escapeAttempt.error).toContain('not defined');
  });

  test('operator template registers and bpy.ops calls execute', () => {
    const document = docWithScript(
      `${scriptTemplate('operator').source}\nbpy.ops.object.simple_operator(amount=2.5)\n`,
    );
    const outcome = runScriptText(document, 'main');
    expect(outcome.error).toBe('');
    expect(document.objects[0]?.transform.position[2]).toBe(2.5);
    const registered = normalizeScripting(document).registered;
    expect(registered[0]?.name).toBe('object.simple_operator');
    expect(registered[0]?.properties[0]?.name).toBe('amount');
    // Second run in a fresh runtime re-loads the class from its text.
    const again = docWithScript('import bpy\nbpy.ops.object.simple_operator(amount=1)\n');
    registered[0]!.sourceTextId = 'defs';
    normalizeScripting(again).registered = registered;
    normalizeScripting(again).texts.push({
      id: 'defs',
      name: 'defs.py',
      source: scriptTemplate('operator').source,
      autoRun: false,
      trusted: true,
      registered: true,
    });
    expect(runScriptText(again, 'main').error).toBe('');
    expect(again.objects[0]?.transform.position[2]).toBe(1);
  });

  test('all templates run cleanly', () => {
    for (const kind of SCRIPTING_CATALOGUE.templates) {
      const template = scriptTemplate(kind);
      const outcome = runScriptText(docWithScript(template.source), 'main');
      expect(`${kind}: ${outcome.error}`).toBe(`${kind}: `);
    }
  });

  test('console persists namespace and completes bpy paths', () => {
    const document = defaultSceneDocument();
    expect(runConsoleLine(document, 'x = 40 + 2').error).toBe('');
    expect(runConsoleLine(document, 'x * 2').value).toBe('84');
    expect(runConsoleLine(document, 'bpy.context.scene.frame_current = 12').error).toBe('');
    expect(normalizeScripting(document).frameCurrent).toBe(12);
    expect(consoleCompletions(document, 'bpy.ops.mesh')).toContain(
      'bpy.ops.mesh.primitive_cube_add',
    );
    expect(consoleCompletions(document, 'x')).toContain('x');
  });

  test('handlers, timers and driver functions re-enter scripts', () => {
    const document = docWithScript(
      [
        'import bpy',
        'def on_frame(scene):',
        '    bpy.data.objects["Cube"].location[0] += 1',
        'def tick():',
        '    bpy.data.objects["Cube"].location[1] += 10',
        '    return 5.0',
        'def wave(frame):',
        '    return frame * 0.5',
        'bpy.app.handlers.frame_change_post.append(on_frame)',
        'bpy.app.timers.register(tick, first_interval=0.01)',
        'bpy.app.driver_namespace["wave"] = wave',
      ].join('\n'),
    );
    expect(runScriptText(document, 'main').error).toBe('');
    expect(fireScriptHandler(document, 'frameChangePost')).toEqual(['on_frame']);
    expect(document.objects[0]?.transform.position[0]).toBe(1);
    expect(tickScriptTimers(document, Date.now() + 1000)).toEqual(['tick']);
    expect(document.objects[0]?.transform.position[1]).toBe(11);
    expect(evaluateDriverFunction(document, 'wave', { frame: 10 })).toBe(5);
    applyScriptingOperator(document, {
      operator: 'registerDriverFunction',
      name: 'double',
      expression: 'frame * 2',
    });
    expect(evaluateDriverFunction(document, 'double', { frame: 21 })).toBe(42);
  });

  test('auto-run trust gate', () => {
    const document = docWithScript('import bpy\nbpy.data.objects["Cube"].location[0] = 9\n');
    const scripting = normalizeScripting(document);
    scripting.texts[0]!.autoRun = true;
    expect(runAutoRunTexts(document)).toEqual([]);
    scripting.trust.autoRunEnabled = true;
    scripting.trust.runOnLoad = true;
    scripting.trust.trustedTextIds = [];
    expect(runAutoRunTexts(document)).toEqual([]);
    scripting.trust.trustedTextIds = ['main'];
    expect(runAutoRunTexts(document)).toEqual(['main.py']);
    expect(document.objects[0]?.transform.position[0]).toBe(9);
  });

  test('add-on manifest install/update/remove and search', () => {
    const document = defaultSceneDocument();
    const manifest = JSON.stringify({
      id: 'my_tool',
      name: 'My Tool',
      version: '1.2.3',
      category: 'Object',
      permissions: ['files'],
      platforms: ['linux-x64'],
    });
    expect(validateManifest(manifest).ok).toBe(true);
    expect(validateManifest('{"id":"Bad ID","version":"1"}').ok).toBe(false);
    expect(
      validateManifest(
        JSON.stringify({ id: 'x', name: 'X', version: '1.0.0', permissions: ['root'] }),
      ).errors[0],
    ).toContain('permission');
    applyScriptingOperator(document, { operator: 'installAddon', manifest });
    applyScriptingOperator(document, {
      operator: 'installAddon',
      manifest: manifest.replace('1.2.3', '1.3.0'),
    });
    const scripting = normalizeScripting(document);
    expect(scripting.addons.find((addon) => addon.id === 'my_tool')?.version).toBe('1.3.0');
    expect(searchAddons(scripting, 'my').some((addon) => addon.id === 'my_tool')).toBe(true);
    applyScriptingOperator(document, { operator: 'toggleAddon', addonId: 'my_tool' });
    expect(normalizeScripting(document).addons.find((a) => a.id === 'my_tool')?.enabled).toBe(true);
    applyScriptingOperator(document, { operator: 'removeAddon', addonId: 'my_tool' });
    expect(normalizeScripting(document).addons.some((a) => a.id === 'my_tool')).toBe(false);
    expect(() =>
      applyScriptingOperator(document, { operator: 'removeAddon', addonId: 'rigify' }),
    ).toThrow('bundled');
  });

  test('text tools, api docs and node wrangler', () => {
    expect(findReplaceScript('a bpy b bpy', 'bpy', 'api')).toEqual({
      source: 'a api b api',
      count: 2,
    });
    const tokens = highlightScript('import bpy  # hi\nx = "s" + 1');
    expect(tokens.some((token) => token.kind === 'keyword' && token.text === 'import')).toBe(true);
    expect(tokens.some((token) => token.kind === 'comment')).toBe(true);
    expect(searchApiDocs('primitive_cube')[0]?.path).toBe('bpy.ops.mesh.primitive_cube_add');

    const document = defaultSceneDocument();
    document.materials = [
      {
        id: 'mat',
        name: 'Mat',
        useNodes: true,
        principled: {} as never,
        blendMode: 'opaque',
        shadowMode: 'opaque',
        backfaceCulling: false,
        transparentShadow: false,
        passIndex: 0,
        lineArtAlpha: 1,
        displacementMethod: 'bump',
        displacementMidlevel: 0.5,
        displacementScale: 1,
        viewportColor: '#ffffff',
        preview: {} as never,
        fakeUser: false,
        nodeTree: {
          nodes: [
            { id: 'n1', type: 'Principled', name: 'Principled', x: 0, y: 0, inputs: {}, props: {} },
            { id: 'n2', type: 'Output', name: 'Output', x: 300, y: 0, inputs: {}, props: {} },
          ],
          links: [
            { id: 'l1', fromNode: 'n1', fromSocket: 'BSDF', toNode: 'n2', toSocket: 'Surface' },
          ],
        },
      } as never,
    ];
    expect(nodeWrangler(document, 'previewNode', 'n1').detail.nodeId).toBe('n1');
    expect(nodeWrangler(document, 'frameSelected').detail.count).toBe(2);
    expect(nodeWrangler(document, 'mixInsert', 'n1').message).toContain('Mix');
    expect(nodeWrangler(document, 'cycleBlendType', 'n1').detail.blendType).toBe('ADD');
    expect(nodeWrangler(document, 'textureSetup', 'n1').detail.nodes).toEqual([
      'TexCoord',
      'Mapping',
      'ImageTexture',
    ]);
    expect(nodeWrangler(document, 'reloadImages').detail.count).toBe(1);
  });

  test('headless job records success and failure', () => {
    const document = docWithScript('print("batch")');
    applyScriptingOperator(document, { operator: 'headlessRun', textId: 'main' });
    const scripting = normalizeScripting(document);
    expect(scripting.jobs[0]?.status).toBe('done');
    expect(scripting.jobs[0]?.log).toEqual(['batch']);
    scripting.texts[0]!.source = 'raise_missing()';
    applyScriptingOperator(document, { operator: 'headlessRun', textId: 'main' });
    expect(normalizeScripting(document).jobs.at(-1)?.status).toBe('error');
  });
});
