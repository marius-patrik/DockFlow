/// <reference types="@rsbuild/core/types" />

declare module '*.css';

declare module '*.yaml' {
  const text: string;
  export default text;
}

declare module '*?worker' {
  const WorkerConstructor: new () => Worker;
  export default WorkerConstructor;
}
