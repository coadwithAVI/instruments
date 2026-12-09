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

export function pinchRatio(lm: Pt[]): number {
  if (!lm[4] || !lm[8] || !lm[5] || !lm[17]) return Infinity;
  const scale = Math.hypot(lm[5].x - lm[17].x, lm[5].y - lm[17].y);
  if (scale < .025) return Infinity;
  return Math.hypot(lm[4].x-lm[8].x, lm[4].y-lm[8].y) / scale;
}

/** Open -> stable target -> deliberate pinch -> release. One event per hand per pinch. */
export class PinchPlayer {
  private states = new Map<string, { target: string | null; since: number; open: boolean; closed: boolean; last: number; lastFire: number; aim?: Pt }>();
  feed(id: string, target: string | null, ratio: number, now: number, level = 5, point?: Pt): { fired: string | null; hint: string } {
    let s = this.states.get(id);
    if (!s || now - s.last > 250) {
      s = {target: null, since: now, open: false, closed: false, last: now, lastFire: -Infinity};
      this.states.set(id, s);
    }
    s.last = now;
    const close = .32 + level * .022;
    const release = close + .25;
    if (!Number.isFinite(ratio)) { this.states.delete(id); return {fired: null, hint: 'Move closer; show your whole hand'}; }
    if (ratio >= release) {
      s.open = true; s.closed = false;
      if (target !== s.target) { s.target = target; s.since = now; }
      s.aim = point;
      return {fired: null, hint: target ? (now-s.since >= 120 ? 'Ready — pinch thumb + index' : 'Hold aim briefly…') : 'Aim index finger inside a clear target'};
    }
    if (ratio <= close && !s.closed) {
      s.closed = true;
      const nearLock = point && s.aim && point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1 && Math.hypot(point.x-s.aim.x, point.y-s.aim.y) <= .065;
      const fired = s.open && s.target != null && ((target != null && target === s.target) || nearLock) && now-s.since >= 120 && now-s.lastFire >= 220 ? s.target : null;
      s.open = false;
      if (fired) s.lastFire = now;
      return {fired, hint: fired ? 'Played! Open thumb + index to repeat' : 'Open thumb + index, aim, then pinch'};
    }
    return {fired: null, hint: s.closed ? 'Open thumb + index to repeat' : 'Open thumb + index fully to prepare'};
  }
  retain(ids: Set<string>) { for (const id of this.states.keys()) if (!ids.has(id)) this.states.delete(id); }
  clear() { this.states.clear(); }
}
