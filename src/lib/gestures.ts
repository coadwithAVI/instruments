/**
 * Gesture state machines (pure — no MediaPipe, no DOM).
 *
 * Core anti-accident design:
 *  - Piano: a note fires ONLY on a deliberate press: the fingertip must cross
 *    the press line while moving DOWN fast enough (tap), or — in mouse/touch
 *    mode — be physically pressed (pointer down). Hovering never fires.
 *  - Drums: a hit fires ONLY on a fast downward strike into the zone.
 *  - Guitar strum: fires ONLY on a fast downward swipe through the strum band.
 * All detectors have per-finger/per-zone cooldowns and a re-arm zone so a
 * single gesture cannot double-trigger.
 */

export interface Pt { x: number; y: number }

export interface SensitivitySettings {
  /** 1 (gentle) .. 10 (very sensitive) */
  level: number;
}

export function pressLineFor(level: number): number {
  // level 10 -> press earlier (line higher); level 1 -> must push further down.
  return 0.58 - (level - 1) * 0.01; // 0.58 .. 0.49; inside the black-key region
}
export function minPressVelocity(level: number): number {
  // normalised units / second, downward (+y)
  return 1.6 - (level - 1) * 0.13; // 1.6 .. 0.43
}
export function minStrikeVelocity(level: number): number {
  return 2.4 - (level - 1) * 0.18; // 2.4 .. 0.78
}
export function strumVelocity(level: number): number {
  return 1.4 - (level - 1) * 0.11; // 1.4 .. 0.41
}

/** Exponential smoothing (one-pole). Higher sensitivity = follows the hand faster. */
export function smoothAlpha(level: number): number {
  return 0.35 + (level - 1) * 0.055; // 0.35 .. 0.845
}

export function lerpPt(prev: Pt, next: Pt, alpha: number): Pt {
  return { x: prev.x + (next.x - prev.x) * alpha, y: prev.y + (next.y - prev.y) * alpha };
}

export interface PressEvent {
  fingerId: string;
  point: Pt; // play-area coords (0..1)
  velocity: number;
}

/**
 * Piano tap detector. Feed every tracked fingertip, once per frame.
 * `pressedIntent` is true for mouse/touch pointer-down. Camera taps require
 * downward velocity past the press line; the finger must then rise above the
 * re-arm line before it can fire again.
 */
export class PianoPressDetector {
  private state = new Map<string, { prev: Pt | null; prevT: number; armed: boolean; cooldownUntil: number }>();

  constructor(private cooldownMs = 260) {}

  feed(fingerId: string, point: Pt, nowMs: number, level: number, pressedIntent = false, allowGestureTap = true): PressEvent | null {
    let s = this.state.get(fingerId);
    if (!s) { s = { prev: null, prevT: nowMs, armed: true, cooldownUntil: 0 }; this.state.set(fingerId, s); }
    const line = pressLineFor(level);
    const rearm = line - 0.16;
    if (point.y < rearm) s.armed = true;

    let vy = 0;
    if (s.prev && nowMs > s.prevT) vy = (point.y - s.prev.y) / ((nowMs - s.prevT) / 1000);
    const crossed = s.prev ? s.prev.y < line && point.y >= line : false;
    const wasArmed = s.armed;
    s.prev = { ...point }; s.prevT = nowMs;
    // Pointer hovering without the button held updates tracking state only — never fires.
    if (!allowGestureTap) return null;

    if (!wasArmed || nowMs < s.cooldownUntil) return null;
    const deliberate =
      pressedIntent ? crossed || point.y >= line
      : crossed && vy >= minPressVelocity(level);
    // Pointer intent also fires if user pressed while already below line but armed from above.
    if (!deliberate) return null;
    if (pressedIntent && !crossed && point.y < line) return null;
    s.armed = false;
    s.cooldownUntil = nowMs + this.cooldownMs;
    return { fingerId, point: { ...point }, velocity: Math.abs(vy) };
  }

  /** Forget a finger (hand lost) so re-appearing hands start armed & clean. */
  release(fingerId: string) { this.state.delete(fingerId); }
  clear() { this.state.clear(); }
}

export interface StrikeEvent { fingerId: string; point: Pt; velocity: number }

/**
 * Drum strike / guitar-strum style detector: fast downward motion.
 * Fires once, then requires the hand to move back up (re-arm) before refiring.
 */
export class DownwardStrikeDetector {
  private state = new Map<string, { prev: Pt | null; prevT: number; armed: boolean; cooldownUntil: number }>();
  constructor(private cooldownMs = 220) {}

  feed(fingerId: string, point: Pt, nowMs: number, minVelocity: number, pointerIntent = false, allowGestureTap = true): StrikeEvent | null {
    let s = this.state.get(fingerId);
    if (!s) { s = { prev: null, prevT: nowMs, armed: true, cooldownUntil: 0 }; this.state.set(fingerId, s); }
    let vy = 0;
    if (s.prev && nowMs > s.prevT) vy = (point.y - s.prev.y) / ((nowMs - s.prevT) / 1000);
    // Re-arm when the hand lifts: back into the upper half, or any clear upward motion.
    if (point.y < 0.45 || vy < -1.0) s.armed = true;
    s.prev = { ...point }; s.prevT = nowMs;
    if (!allowGestureTap) return null; // e.g. mouse moving without button held
    if (!s.armed || nowMs < s.cooldownUntil) return null;
    const ok = pointerIntent ? true : vy >= minVelocity;
    if (!ok) return null;
    s.armed = false;
    s.cooldownUntil = nowMs + this.cooldownMs;
    return { fingerId, point: { ...point }, velocity: Math.abs(vy) };
  }
  release(fingerId: string) { this.state.delete(fingerId); }
  clear() { this.state.clear(); }
}

/** Convert a display-space (mirrored) video point into play-area coords. */
export interface PlayArea { x: number; y: number; w: number; h: number }

export function toPlayArea(p: Pt, area: PlayArea): Pt {
  return { x: (p.x - area.x) / area.w, y: (p.y - area.y) / area.h };
}

export function insidePlayArea(p: Pt): boolean {
  return p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1;
}

/** MediaPipe hand landmark indices: thumb tip 4, index 8, middle 12, ring 16, pinky 20. */
export const FINGERTIP_INDICES = [4, 8, 12, 16, 20] as const;
export const FINGER_NAMES = ['thumb', 'index', 'middle', 'ring', 'pinky'] as const;

/** Is a finger extended? (tip farther from wrist than the PIP joint) */
export function isFingerExtended(lm: Pt[], tip: number): boolean {
  const wrist = lm[0]; const pip = lm[tip - 2]; const t = lm[tip];
  if (!wrist || !pip || !t) return false;
  const dTip = Math.hypot(t.x - wrist.x, t.y - wrist.y);
  const dPip = Math.hypot(pip.x - wrist.x, pip.y - wrist.y);
  return dTip > dPip;
}

export function palmCenter(lm: Pt[]): Pt {
  // Use middle-finger MCP (9) blended with wrist for a stable palm point.
  const wrist = lm[0]; const mcp = lm[9];
  if (!wrist || !mcp) return wrist ?? { x: 0.5, y: 0.5 };
  return { x: (wrist.x + mcp.x) / 2, y: (wrist.y + mcp.y) / 2 };
}

/** Per-finger press relative to its knuckle: palm translation is not a keystroke. */
export class AirPianoPressDetector {
  private states = new Map<string, { top: number; bottom: number; prev: number; time: number; down: boolean; firedAt: number }>();
  feed(id: string, lm: Pt[], tip: number, now: number, level: number): boolean {
    const base = lm[tip === 4 ? 2 : tip - 3];
    const p = lm[tip];
    if (!p || !base || !lm[5] || !lm[17]) { this.states.delete(id); return false; }
    const scale = Math.hypot(lm[5].x-lm[17].x, lm[5].y-lm[17].y);
    if (scale < .025) { this.states.delete(id); return false; }
    const y = (p.y-base.y)/scale;
    let s = this.states.get(id);
    if (!s || now-s.time > 250) {
      this.states.set(id, {top:y,bottom:y,prev:y,time:now,down:false,firedAt:-Infinity});
      return false;
    }
    const dt = (now-s.time)/1000;
    if (dt <= 0) return false;
    const velocity = (y-s.prev)/dt;
    s.prev=y; s.time=now;
    const travel = .27 - Math.max(1,Math.min(10,level))*.014;
    if (s.down) {
      s.bottom=Math.max(s.bottom,y);
      if (s.bottom-y >= travel*.7) { s.down=false; s.top=y; }
      return false;
    }
    s.top=Math.min(s.top,y);
    if (y-s.top >= travel && velocity >= .6 && now-s.firedAt >= 150) {
      s.down=true; s.bottom=y; s.firedAt=now; return true;
    }
    return false;
  }
  release(id: string) { this.states.delete(id); }
  clear() { this.states.clear(); }
}
