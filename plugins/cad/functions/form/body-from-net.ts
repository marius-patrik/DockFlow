import type { CadFormBody } from '../../cad-types';
import type { FormNet } from './form-types';

export const bodyFromNet = (net: FormNet): CadFormBody => ({
  vertices: net.vertices,
  faces: net.faces,
  creases: net.creases.map((key) => key.split('-').map(Number) as [number, number]),
  symmetry: null,
  displayMode: 'smoothBox',
});
