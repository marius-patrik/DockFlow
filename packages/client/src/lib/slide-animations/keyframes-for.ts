/** CSS keyframes per motion template; exit reverses entrance. */
export function keyframesFor(
  motion: string,
  direction: string,
): { from: string; mid?: string; to: string } {
  const dx = direction === 'left' ? 60 : direction === 'right' ? -60 : 0;
  const dy = direction === 'top' ? 60 : direction === 'bottom' || direction === 'none' ? -60 : 0;
  switch (motion) {
    case 'appear':
      return { from: 'opacity:0', to: 'opacity:1' };
    case 'fade':
      return { from: 'opacity:0', to: 'opacity:1' };
    case 'fly':
    case 'crawl':
      return {
        from: `opacity:0;transform:translate(${dx || 0}%,${dy}%)`,
        to: 'opacity:1;transform:translate(0,0)',
      };
    case 'float':
      return {
        from: `opacity:0;transform:translate(${dx / 3}%,${dy / 3}%)`,
        to: 'opacity:1;transform:translate(0,0)',
      };
    case 'split':
      return {
        from: `clip-path:inset(${direction === 'vertical' ? '50% 0 50% 0' : '0 50% 0 50%'})`,
        to: 'clip-path:inset(0 0 0 0)',
      };
    case 'wipe':
      return {
        from: `clip-path:inset(0 ${direction === 'left' ? '0 0 100%' : '100% 0 0'})`,
        to: 'clip-path:inset(0 0 0 0)',
      };
    case 'shape-clip':
      return { from: 'clip-path:circle(0% at 50% 50%)', to: 'clip-path:circle(75% at 50% 50%)' };
    case 'wheel':
      return {
        from: 'opacity:0;transform:rotate(-90deg) scale(0.6)',
        to: 'opacity:1;transform:none',
      };
    case 'bars':
    case 'strips':
    case 'checker':
      return { from: 'opacity:0;filter:blur(6px)', to: 'opacity:1;filter:none' };
    case 'grow':
      return {
        from: 'opacity:0;transform:scale(0.4) rotate(-30deg)',
        to: 'opacity:1;transform:none',
      };
    case 'zoom':
    case 'faded-zoom':
      return {
        from: `opacity:0;transform:scale(${direction === 'out' ? 1.8 : 0.3})`,
        to: 'opacity:1;transform:none',
      };
    case 'swivel':
      return { from: 'opacity:0;transform:rotateY(90deg)', to: 'opacity:1;transform:none' };
    case 'bounce':
      return {
        from: 'opacity:0;transform:translateY(-120%)',
        mid: 'opacity:1;transform:translateY(8%)',
        to: 'opacity:1;transform:none',
      };
    case 'peek':
      return {
        from: `opacity:0;transform:translate(${dx / 2}%,${dy / 2}%) scale(0.8)`,
        to: 'opacity:1;transform:none',
      };
    case 'stretch':
      return {
        from: `opacity:0;transform:scale${direction === 'vertical' ? 'Y' : 'X'}(0.1)`,
        to: 'opacity:1;transform:none',
      };
    case 'wedge':
      return {
        from: 'clip-path:polygon(50% 50%,50% 0,50% 0)',
        to: 'clip-path:polygon(50% 50%,-50% 0,150% 0,150% 100%,-50% 100%)',
      };
    case 'dissolve':
      return { from: 'opacity:0;filter:contrast(2) blur(3px)', to: 'opacity:1;filter:none' };
    case 'flash':
      return {
        from: 'opacity:0',
        mid: 'opacity:1;filter:brightness(2)',
        to: 'opacity:1;filter:none',
      };
    case 'pinwheel':
    case 'spiral':
      return {
        from: 'opacity:0;transform:rotate(-360deg) scale(0.2)',
        to: 'opacity:1;transform:none',
      };
    case 'rise':
    case 'ascend':
      return { from: 'opacity:0;transform:translateY(40%)', to: 'opacity:1;transform:none' };
    case 'revolve':
      return {
        from: 'opacity:0;transform:rotate(180deg) scale(0.5)',
        to: 'opacity:1;transform:none',
      };
    case 'sling':
    case 'glide':
    case 'wind':
      return {
        from: `opacity:0;transform:translate(${dx || -80}%,0) skewX(-12deg)`,
        to: 'opacity:1;transform:none',
      };
    case 'thread':
    case 'curve':
    case 'boomerang':
      return {
        from: 'opacity:0;transform:translate(-40%,30%) rotate(-20deg)',
        mid: 'opacity:1;transform:translate(10%,-10%) rotate(6deg)',
        to: 'opacity:1;transform:none',
      };
    case 'unfold':
      return { from: 'opacity:0;transform:rotateX(90deg)', to: 'opacity:1;transform:none' };
    case 'credits':
      return { from: 'opacity:0;transform:translateY(80%)', to: 'opacity:1;transform:none' };
    case 'waterfall':
      return {
        from: 'opacity:0;transform:translateY(-60%) scaleY(1.4)',
        to: 'opacity:1;transform:none',
      };
    case 'pulse':
      return { from: 'transform:scale(1)', mid: 'transform:scale(1.15)', to: 'transform:scale(1)' };
    case 'teeter':
      return {
        from: 'transform:rotate(0)',
        mid: 'transform:rotate(4deg)',
        to: 'transform:rotate(0)',
      };
    case 'spin':
      return {
        from: 'transform:rotate(0)',
        to: `transform:rotate(${direction === 'counterclockwise' ? -360 : 360}deg)`,
      };
    case 'transparency':
      return { from: 'opacity:1', mid: 'opacity:0.4', to: 'opacity:1' };
    case 'color':
    case 'brush':
      return {
        from: 'filter:hue-rotate(0)',
        mid: 'filter:hue-rotate(90deg) saturate(2)',
        to: 'filter:none',
      };
    case 'darken':
      return { from: 'filter:brightness(1)', to: 'filter:brightness(0.6)' };
    case 'lighten':
      return { from: 'filter:brightness(1)', to: 'filter:brightness(1.5)' };
    case 'desaturate':
      return { from: 'filter:saturate(1)', to: 'filter:saturate(0)' };
    case 'wave':
      return {
        from: 'transform:translateY(0)',
        mid: 'transform:translateY(-6%) rotate(2deg)',
        to: 'transform:none',
      };
    case 'shimmer':
      return { from: 'filter:brightness(1)', mid: 'filter:brightness(1.8)', to: 'filter:none' };
    case 'flicker':
      return { from: 'opacity:1', mid: 'opacity:0.2', to: 'opacity:1' };
    default:
      return { from: 'opacity:0', to: 'opacity:1' };
  }
}
