import type { Board } from '@dockflow/lib/pcb/board';
import type { Box3 } from '@dockflow/lib/pcb/interchange';
import { f3 } from '@dockflow/lib/pcb/interchange-f3';
import type { OutputFile } from '@dockflow/lib/pcb/manufacturing';
import { boardOutline, componentHeight } from '@dockflow/lib/pcb/view3d';

/** STEP AP214 export: board substrate + component bodies as faceted solids. */
export function exportStep(board: Board, projectName = 'dockflow'): OutputFile {
  const outline = boardOutline(board);
  const xs = outline.map((p) => p[0]);
  const ys = outline.map((p) => p[1]);
  const boxes: Box3[] = [
    {
      name: 'BOARD',
      min: [Math.min(...xs), -Math.max(...ys), -board.thickness],
      max: [Math.max(...xs), -Math.min(...ys), 0],
    },
  ];
  for (const fp of board.footprints) {
    const height = componentHeight(fp.libId);
    const w = Math.max(fp.courtyardWidth, 1);
    const h = Math.max(fp.courtyardHeight, 1);
    const top = fp.layer !== 'B.Cu';
    boxes.push({
      name: fp.reference.replace(/[^A-Za-z0-9_]/g, '_'),
      min: [fp.x - w / 2, -(fp.y + h / 2), top ? 0 : -board.thickness - height],
      max: [fp.x + w / 2, -(fp.y - h / 2), top ? height : -board.thickness],
    });
  }
  const entities: string[] = [];
  let id = 0;
  const next = () => {
    id += 1;
    return id;
  };
  const pointIds = new Map<string, number>();
  const point = (x: number, y: number, z: number): number => {
    const key = `${f3(x)},${f3(y)},${f3(z)}`;
    const existing = pointIds.get(key);
    if (existing) return existing;
    const pid = next();
    pointIds.set(key, pid);
    entities.push(`#${pid}=CARTESIAN_POINT('',(${f3(x)},${f3(y)},${f3(z)}));`);
    return pid;
  };
  const shellIds: number[] = [];
  for (const box of boxes) {
    const [x1, y1, z1] = box.min;
    const [x2, y2, z2] = box.max;
    const corners: Array<[number, number, number]> = [
      [x1, y1, z1],
      [x2, y1, z1],
      [x2, y2, z1],
      [x1, y2, z1],
      [x1, y1, z2],
      [x2, y1, z2],
      [x2, y2, z2],
      [x1, y2, z2],
    ];
    const faces = [
      [0, 3, 2, 1],
      [4, 5, 6, 7],
      [0, 1, 5, 4],
      [1, 2, 6, 5],
      [2, 3, 7, 6],
      [3, 0, 4, 7],
    ];
    const faceIds: number[] = [];
    for (const face of faces) {
      const loopId = next();
      const pts = face.map((index) => {
        const corner = corners[index] as [number, number, number];
        return `#${point(corner[0], corner[1], corner[2])}`;
      });
      entities.push(`#${loopId}=POLY_LOOP('',(${pts.join(',')}));`);
      const boundId = next();
      entities.push(`#${boundId}=FACE_OUTER_BOUND('',#${loopId},.T.);`);
      const faceId = next();
      entities.push(`#${faceId}=FACE('',(#${boundId}));`);
      faceIds.push(faceId);
    }
    const shellId = next();
    entities.push(
      `#${shellId}=CLOSED_SHELL('${box.name}',(${faceIds.map((f) => `#${f}`).join(',')}));`,
    );
    shellIds.push(shellId);
  }
  const brepIds = shellIds.map((shellId, index) => {
    const brepId = next();
    entities.push(`#${brepId}=FACETED_BREP('${boxes[index]?.name ?? 'SOLID'}',#${shellId});`);
    return brepId;
  });
  const lengthUnit = next();
  entities.push(`#${lengthUnit}=SI_UNIT(.MILLI.,.METRE.);`);
  const angleUnit = next();
  entities.push(`#${angleUnit}=SI_UNIT($,.RADIAN.);`);
  const solidAngleUnit = next();
  entities.push(`#${solidAngleUnit}=SI_UNIT($,.STERADIAN.);`);
  const uncertainty = next();
  entities.push(
    `#${uncertainty}=UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(0.01),#${lengthUnit},'DISTANCE_ACCURACY_VALUE','Maximum Tolerance');`,
  );
  const context = next();
  entities.push(
    `#${context}=GEOMETRIC_REPRESENTATION_CONTEXT(3);`,
    `#${context + 1000}=GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((#${uncertainty}));`,
  );
  const representation = next();
  entities.push(
    `#${representation}=ADVANCED_BREP_SHAPE_REPRESENTATION('${projectName}',(${brepIds
      .map((b) => `#${b}`)
      .join(',')}),#${context});`,
  );
  const product = next();
  entities.push(`#${product}=PRODUCT('${projectName}','${projectName}','',());`);
  const content = [
    'ISO-10303-21;',
    'HEADER;',
    `FILE_DESCRIPTION(('Dockflow PCB STEP export'),'2;1');`,
    `FILE_NAME('${projectName}.step','2026-12-27T00:00:00',('Dockflow'),('Dockflow'),'Dockflow','','');`,
    "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 }'));",
    'ENDSEC;',
    'DATA;',
    ...entities,
    'ENDSEC;',
    'END-ISO-10303-21;',
    '',
  ].join('\n');
  return { filename: `${projectName}.step`, content };
}
