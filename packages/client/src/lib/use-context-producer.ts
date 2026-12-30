import { useEffect, useId, useRef } from 'react';
import { type ContextProducer, producers } from './context-bus';

export function useContextProducer(producer: ContextProducer): void {
  const instanceKey = useId();
  const latest = useRef(producer);
  latest.current = producer;
  const typesKey = producer.targetTypes.join(',');
  useEffect(() => {
    producers.set(instanceKey, {
      targetTypes: typesKey.split(','),
      capture: (target) => latest.current.capture(target),
    });
    return () => {
      producers.delete(instanceKey);
    };
  }, [instanceKey, typesKey]);
}
