import type { Pt } from './gestures';

/** Match by geometry rather than MediaPipe array order; crossing/uncertain matches reset. */
export class HandIdentityTracker {
  private previous: { id: string; point: Pt }[] = [];
  private serial = 0;
  assign<T extends { landmarks: Pt[] }>(hands: T[]): (T & { id: string })[] {
    const point = (h: T): Pt => h.landmarks[0];
    const distance = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
    const candidates: { hi: number; pi: number; d: number }[] = [];
    hands.forEach((h, hi) => this.previous.forEach((p, pi) => {
      candidates.push({hi, pi, d: distance(point(h), p.point)});
    }));
    // If either identity could equally plausibly describe a hand, don't transfer gesture state.
    const ambiguous = hands.some((_, hi) => {
      const ds = candidates.filter(c => c.hi === hi).sort((a,b) => a.d-b.d);
      return ds.length > 1 && ds[0].d < .25 && Math.abs(ds[0].d - ds[1].d) < .04;
    }) || (hands.length === 2 && distance(point(hands[0]), point(hands[1])) < .08);
    if (ambiguous) { this.previous = []; return []; }
    const used = new Set<number>();
    const ids = new Map<number, string>();
    candidates.sort((a,b) => a.d-b.d).forEach(c => {
      if (c.d > .25 || used.has(c.pi) || ids.has(c.hi)) return;
      used.add(c.pi); ids.set(c.hi, this.previous[c.pi].id);
    });
    const result = hands.map((h, hi) => ({...h, id: ids.get(hi) ?? `hand-${++this.serial}`}));
    this.previous = result.map(h => ({id: h.id, point: point(h)}));
    return result;
  }
  clear() { this.previous = []; }
}
