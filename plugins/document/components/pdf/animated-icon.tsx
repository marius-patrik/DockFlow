import { animatedIcon, type IconProps } from '@dockflow/lib/components/AnimatedIcon';
import type { ComponentType } from 'react';
import type { animatedIcon, IconProps } from '@/components/AnimatedIcon';

export type RawIcon = Parameters<typeof animatedIcon>[0];

export const cache = new WeakMap<RawIcon, ComponentType<IconProps>>();
