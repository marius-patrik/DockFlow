import { ROOT_COMPONENT_ID } from './bodies';

export const isRootComponent = (componentId: string | undefined) =>
  componentId === undefined || componentId === ROOT_COMPONENT_ID;
