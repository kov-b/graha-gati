// Where the names go beside the planets on the front page. They used to be pushed down, one below the other, and on a
// phone a name then stood nearer to another planet than to its own.
interface Strip {
  x: number;
  y: number;
  w: number;
}
const LINE = 17;
const EDGE = 6;
const STEPS = [0, 1, -1, 2, -2, 3, -3];

/** `names`: where each planet is on the screen, and how wide its name is. `keep`: what no name may cover. */
export function beside(names: Strip[], width: number, keep: Strip[] = []): { x: number; y: number; left: boolean }[] {
  const taken = [...keep];
  const free = (x: number, y: number, w: number) =>
    taken.every((t) => x >= t.x + t.w || t.x >= x + w || Math.abs(t.y - y) >= LINE);
  const put = new Map<Strip, { x: number; y: number; left: boolean }>();
  for (const name of [...names].sort((a, b) => a.y - b.y)) {
    let place: { x: number; y: number; left: boolean } | null = null;
    for (const step of STEPS) {
      for (const left of [false, true]) {
        const x = left ? name.x - name.w : name.x;
        const y = name.y + step * LINE;
        if (x < EDGE || x + name.w > width - EDGE || !free(x, y, name.w)) continue;
        place = { x, y, left };
        break;
      }
      if (place) break;
    }
    const left = name.x + name.w > width - EDGE;
    place ??= { x: left ? name.x - name.w : name.x, y: name.y, left };
    taken.push({ x: place.x, y: place.y, w: name.w });
    put.set(name, place);
  }
  return names.map((name) => put.get(name)!);
}
