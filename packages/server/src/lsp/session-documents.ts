export interface TextChangeLike {
  range?: {
    start: { line: number; character: number };
    end: { line: number; character: number };
  };
  text: string;
}
