import type { Pt } from './gestures';

// Guitar-only compatibility control. Piano does not use this detector.
export function guitarPinchRatio(lm: Pt[]): number {
  if (!lm[4] || !lm[8] || !lm[5] || !lm[17]) return Infinity;
  const scale = Math.hypot(lm[5].x - lm[17].x, lm[5].y - lm[17].y);
  if (scale < .025) return Infinity;
  return Math.hypot(lm[4].x-lm[8].x, lm[4].y-lm[8].y) / scale;
}

/** Open -> stable target -> deliberate pinch -> release. One event per hand per pinch. */
export class GuitarPinchStrum {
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
