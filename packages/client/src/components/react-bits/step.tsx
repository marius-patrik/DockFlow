'use client';

import type { ReactNode } from 'react';

export interface StepProps {
  children?: ReactNode;
  title?: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
}

export function Step({ children }: StepProps) {
  return <div className="min-w-0">{children}</div>;
}
