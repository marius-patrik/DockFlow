/**
 * Animated SVG/CSS export (documented scope): repeat/blend artwork
 * gets a CSS pulse/fade animation class; geometry stays the evaluated
 * static artwork, animation is presentation-only.
 */
export function animatedSvgMarkup(svg: string, mode: 'pulse' | 'fade' | 'spin'): string {
  const keyframes =
    mode === 'pulse'
      ? '@keyframes dockflow-anim{0%,100%{transform:scale(1)}50%{transform:scale(1.04)}}'
      : mode === 'fade'
        ? '@keyframes dockflow-anim{0%,100%{opacity:1}50%{opacity:.55}}'
        : '@keyframes dockflow-anim{from{transform:rotate(0)}to{transform:rotate(360deg)}}';
  const style = `<style>${keyframes}.dockflow-animated{transform-origin:center;animation:dockflow-anim 2.4s ease-in-out infinite}@media (prefers-reduced-motion:reduce){.dockflow-animated{animation:none}}</style>`;
  return svg
    .replace(/(<svg[^>]*>)/, `$1${style}`)
    .replace(/<g(\s|>)/g, '<g class="dockflow-animated"$1');
}
