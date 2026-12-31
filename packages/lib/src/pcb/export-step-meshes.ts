import type { ModelMesh } from '@dockflow/lib/pcb/model-mesh';

/**
 * Faceted AP214 export of named meshes (mm, z-up model space; written
 * with STEP y-up convention negated by the caller when placing boards).
 * Re-parsing with parseStepModel round-trips vertices and faces.
 */
export function exportStepMeshes(meshes: ModelMesh[], projectName = 'dockflow'): string {
  const entities: string[] = [];
  let id = 0;
  const next = () => {
    id += 1;
    return id;
  };
  const f = (v: number) => (Math.round(v * 1000) / 1000).toFixed(3);
  const shellIds: number[] = [];
  for (const mesh of meshes) {
    const pointIds = mesh.vertices.map((v) => {
      const pid = next();
      entities.push(`#${pid}=CARTESIAN_POINT('',(${f(v[0])},${f(v[1])},${f(v[2])}));`);
      return pid;
    });
    const faceIds: number[] = [];
    for (const face of mesh.faces) {
      const loopId = next();
      entities.push(`#${loopId}=POLY_LOOP('',(${face.map((i) => `#${pointIds[i]}`).join(',')}));`);
      const boundId = next();
      entities.push(`#${boundId}=FACE_OUTER_BOUND('',#${loopId},.T.);`);
      const faceId = next();
      entities.push(`#${faceId}=FACE('',(#${boundId}));`);
      faceIds.push(faceId);
    }
    const shellId = next();
    const safeName = mesh.name.replace(/[^A-Za-z0-9_ -]/g, '_');
    entities.push(
      `#${shellId}=CLOSED_SHELL('${safeName}',(${faceIds.map((x) => `#${x}`).join(',')}));`,
    );
    shellIds.push(shellId);
  }
  const brepIds = shellIds.map((shellId, index) => {
    const brepId = next();
    entities.push(
      `#${brepId}=FACETED_BREP('${meshes[index]?.name.replace(/[^A-Za-z0-9_ -]/g, '_') ?? 'SOLID'}',#${shellId});`,
    );
    return brepId;
  });
  const lengthUnit = next();
  entities.push(`#${lengthUnit}=SI_UNIT(.MILLI.,.METRE.);`);
  const uncertainty = next();
  entities.push(
    `#${uncertainty}=UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(0.01),#${lengthUnit},'DISTANCE_ACCURACY_VALUE','Maximum Tolerance');`,
  );
  const context = next();
  entities.push(`#${context}=GEOMETRIC_REPRESENTATION_CONTEXT(3);`);
  const representation = next();
  entities.push(
    `#${representation}=ADVANCED_BREP_SHAPE_REPRESENTATION('${projectName}',(${brepIds
      .map((b) => `#${b}`)
      .join(',')}),#${context});`,
  );
  const product = next();
  entities.push(`#${product}=PRODUCT('${projectName}','${projectName}','',());`);
  return [
    'ISO-10303-21;',
    'HEADER;',
    `FILE_DESCRIPTION(('Dockflow PCB STEP export'),'2;1');`,
    `FILE_NAME('${projectName}.step','2026-12-28T00:00:00',('Dockflow'),('Dockflow'),'Dockflow','','');`,
    "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 }'));",
    'ENDSEC;',
    'DATA;',
    ...entities,
    'ENDSEC;',
    'END-ISO-10303-21;',
    '',
  ].join('\n');
}
