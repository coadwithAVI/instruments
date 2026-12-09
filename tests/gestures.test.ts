import { describe, it, expect } from 'vitest';
import { PianoPressDetector, DownwardStrikeDetector, pressLineFor, toPlayArea } from '../src/lib/gestures';

describe('piano press gesture (hover must NOT trigger)', () => {
  it('slow hover below the line does not fire', () => {
    const d = new PianoPressDetector();
    // creep slowly downward over 1s across the press line: velocity too low
    let ev = null as ReturnType<PianoPressDetector['feed']>;
    for (let i = 0; i <= 20; i++) {
      const y = 0.5 + i * 0.02; // 0.5 -> 0.9 slowly
      const r = d.feed('index', { x: 0.5, y }, i * 50, 5);
      if (r) ev = r;
    }
    expect(ev).toBeNull();
  });
  it('fast downward tap across the line fires exactly once', () => {
    const d = new PianoPressDetector();
    d.feed('index', { x: 0.5, y: 0.4 }, 0, 5);
    const ev = d.feed('index', { x: 0.5, y: 0.85 }, 60, 5); // crosses + fast
    expect(ev).not.toBeNull();
    const again = d.feed('index', { x: 0.5, y: 0.9 }, 90, 5); // still down: no double fire
    expect(again).toBeNull();
  });
  it('finger must re-arm (rise up) before firing again', () => {
    const d = new PianoPressDetector();
    d.feed('index', { x: 0.5, y: 0.4 }, 0, 5);
    d.feed('index', { x: 0.5, y: 0.85 }, 60, 5);
    d.feed('index', { x: 0.5, y: 0.3 }, 500, 5); // rise -> re-arm
    const ev = d.feed('index', { x: 0.5, y: 0.85 }, 560, 5);
    expect(ev).not.toBeNull();
  });
  it('mouse/touch press intent fires on press even without camera velocity', () => {
    const d = new PianoPressDetector();
    d.feed('pointer', { x: 0.5, y: 0.4 }, 0, 5, false);
    const ev = d.feed('pointer', { x: 0.5, y: 0.8 }, 100, 5, true);
    expect(ev).not.toBeNull();
  });
  it('press line moves with sensitivity', () => {
    expect(pressLineFor(10)).toBeLessThan(pressLineFor(1));
  });
  it('simultaneous fingers are independent', () => {
    const d = new PianoPressDetector();
    d.feed('index', { x: 0.3, y: 0.4 }, 0, 5);
    d.feed('middle', { x: 0.6, y: 0.4 }, 0, 5);
    expect(d.feed('index', { x: 0.3, y: 0.85 }, 50, 5)).not.toBeNull();
    expect(d.feed('middle', { x: 0.6, y: 0.85 }, 55, 5)).not.toBeNull();
  });
});

describe('drum strike gesture', () => {
  it('slow movement into a zone does not fire; fast strike does', () => {
    const d = new DownwardStrikeDetector();
    d.feed('index', { x: 0.5, y: 0.3 }, 0, 1.2);
    expect(d.feed('index', { x: 0.5, y: 0.42 }, 200, 1.2)).toBeNull(); // slow
    const d2 = new DownwardStrikeDetector();
    d2.feed('index', { x: 0.5, y: 0.3 }, 0, 1.2);
    expect(d2.feed('index', { x: 0.5, y: 0.7 }, 80, 1.2)).not.toBeNull(); // fast
  });
});

describe('play-area mapping', () => {
  it('converts display coords into play-area coords', () => {
    const area = { x: 0.1, y: 0.1, w: 0.8, h: 0.8 };
    expect(toPlayArea({ x: 0.1, y: 0.1 }, area)).toEqual({ x: 0, y: 0 });
    expect(toPlayArea({ x: 0.9, y: 0.9 }, area).x).toBeCloseTo(1);
    expect(toPlayArea({ x: 0.5, y: 0.5 }, area).y).toBeCloseTo(0.5);
  });
});

describe('anti-accident guards (added after review)', () => {
  it('pointer hover without button held never fires piano or drums, even when fast', () => {
    const p = new PianoPressDetector();
    p.feed('pointer', { x: 0.5, y: 0.4 }, 0, 8, false, false);
    expect(p.feed('pointer', { x: 0.5, y: 0.9 }, 40, 8, false, false)).toBeNull();
    const d = new DownwardStrikeDetector();
    d.feed('pointer', { x: 0.5, y: 0.3 }, 0, 1.0, false, false);
    expect(d.feed('pointer', { x: 0.5, y: 0.85 }, 50, 1.0, false, false)).toBeNull();
  });
  it('drum detector re-arms on upward motion (repeated low hits like kick work)', () => {
    const d = new DownwardStrikeDetector();
    d.feed('index', { x: 0.5, y: 0.55 }, 0, 1.2);
    expect(d.feed('index', { x: 0.5, y: 0.8 }, 60, 1.2)).not.toBeNull(); // strike 1 (low)
    d.feed('index', { x: 0.5, y: 0.62 }, 200, 1.2); // lift up (vy<0 fast-ish) -> re-arm
    d.feed('index', { x: 0.5, y: 0.58 }, 380, 1.2);
    expect(d.feed('index', { x: 0.5, y: 0.82 }, 440, 1.2)).not.toBeNull(); // strike 2
  });
});
