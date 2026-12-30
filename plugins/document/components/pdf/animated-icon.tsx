import { animatedIcon, type IconProps } from '@dockflow/lib/components/AnimatedIcon';
import type { ComponentType } from 'react';
import type { IconProps } from '@/components/AnimatedIcon';
import type { animatedIcon } from '@/components/animated-icon';

export type RawIcon = Parameters<typeof animatedIcon>[0];

export const cache = new WeakMap<RawIcon, ComponentType<IconProps>>();
