import type { animatedIcon, IconProps } from '@dockflow/lib/components/AnimatedIcon';
import type { ComponentType } from 'react';

export type RawIcon = Parameters<typeof animatedIcon>[0];

export const cache = new WeakMap<RawIcon, ComponentType<IconProps>>();

export { HoverAnimatedIcon } from './hover-animated-icon';
export { toolbarAnimatedIcon } from './toolbar-animated-icon';
export { wrappedAnimatedIcon } from './wrapped-animated-icon';
