// The planets on the front page can be turned by hand: a finger or the mouse sideways, or the arrow keys. Up and down
// still scrolls, and two fingers still enlarge the page, because the style sheet leaves both to the browser.
type Vec = [number, number, number];
interface Place {
  open: () => boolean; // whether the planets are the thing on the screen
  still: () => boolean; // whether the visitor asked their device for less motion
  width: () => number;
}

/** A point carried around the Sun, at its own height and distance. */
export const turned = ([x, y, z]: Vec, angle: number): Vec => [
  x * Math.cos(angle) + z * Math.sin(angle),
  y,
  z * Math.cos(angle) - x * Math.sin(angle),
];

export function turner(box: HTMLElement, { open, still, width }: Place) {
  const TAP = 6; // a finger that means to tap moves this much, in pixels
  const FASTEST = 2.5; // radians a second, so that a hard flick does not make anybody dizzy
  let angle = 0;
  let speed = 0;
  let changed = false;
  let from: { id: number; x: number; far: boolean; pushed: number } | null = null;

  const by = (radians: number) => {
    angle = (angle + radians) % (2 * Math.PI);
    changed = true;
  };
  const down = (e: PointerEvent) => {
    if (!open() || !e.isPrimary || e.button !== 0) return;
    if ((e.target as Element).closest('a, button, input, summary, video, [role=button]')) return;
    from = { id: e.pointerId, x: e.clientX, far: false, pushed: 0 };
    speed = 0;
  };
  const move = (e: PointerEvent) => {
    if (!from || e.pointerId !== from.id) return;
    const dx = e.clientX - from.x;
    if (!from.far && Math.abs(dx) < TAP) return;
    from.far = true;
    from.x = e.clientX;
    const radians = (-dx / Math.max(1, width())) * Math.PI;
    from.pushed += radians;
    by(radians);
    box.classList.add('lp-held');
  };
  const end = () => {
    if (from && still()) speed = 0;
    from = null;
    box.classList.remove('lp-held');
  };
  box.addEventListener('pointerdown', down);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);

  return {
    angle: () => angle,
    /** One frame of `dt` seconds; says whether there is anything new to draw. */
    step(dt: number): boolean {
      if (from) {
        if (dt > 0) speed = Math.max(-FASTEST, Math.min(FASTEST, speed * 0.6 + (from.pushed / dt) * 0.4));
        from.pushed = 0;
      } else if (Math.abs(speed) > 0.01) {
        by(speed * dt);
        speed *= Math.exp(-dt * 2.4);
      } else speed = 0;
      const draw = changed;
      changed = false;
      return draw;
    },
    key(name: string): boolean {
      if (!open() || (name !== 'ArrowLeft' && name !== 'ArrowRight')) return false;
      by(name === 'ArrowRight' ? -0.2 : 0.2);
      return true;
    },
  };
}
