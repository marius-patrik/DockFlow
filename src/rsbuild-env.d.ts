/// <reference types="@rsbuild/core/types" />

declare module '*.css';

declare module '*?worker' {
  const WorkerConstructor: new () => Worker;
  export default WorkerConstructor;
}
