import { Separator as SeparatorPrimitive } from '@base-ui/react/separator';
import { cn } from 'cn';

function Separator({ className, orientation = 'horizontal', ...props }: SeparatorPrimitive.Props) {
  return (
    <SeparatorPrimitive
      data-slot="separator"
      orientation={orientation}
      // Centred on the cross axis by default, both orientations: a
      // vertical separator with a definite (shorter-than-row) height
      // under align-self:stretch behaves as flex-start, which pinned
      // statusbar/toolbar separators one spacing token above centre.
      // Length defaults to the full cross size; callers shorten it
      // with an explicit height/width and it stays centred.
      className={cn('shrink-0 self-center data-horizontal:w-full data-vertical:h-full', className)}
      {...props}
    />
  );
}

export { Separator };
