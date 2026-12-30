import { producers } from './context-bus';

export function hasContextProducer(targetType: string): boolean {
  for (const producer of producers.values()) {
    if (producer.targetTypes.includes(targetType)) return true;
  }
  return false;
}
