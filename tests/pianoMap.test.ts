import { describe, it, expect } from 'vitest';
import { mapPianoPoint, shiftRangeByOctaves } from '../src/lib/pianoKeyMap';

describe('piano key mapping (2-octave view C4..B5, midi 60..83)', () => {
  it('left edge centre-low maps to C4 white key', () => {
    const r = mapPianoPoint(0.02, 0.9, 60, 83);
    expect(r.midi).toBe(60);
    expect(r.isBlack).toBe(false);
  });
  it('top area near first boundary maps to C#4 black key', () => {
    // 14 white keys in C4..B5; first boundary at u=1/14≈0.0714
    const r = mapPianoPoint(1 / 14, 0.3, 60, 83);
    expect(r.midi).toBe(61);
    expect(r.isBlack).toBe(true);
  });
  it('top area away from boundary stays a white key (E4)', () => {
    // E is white index 2 (C,D,E): centre u=(2.5)/14
    const r = mapPianoPoint(2.5 / 14, 0.3, 60, 83);
    expect(r.midi).toBe(64);
  });
  it('right edge maps to B5', () => {
    const r = mapPianoPoint(0.99, 0.9, 60, 83);
    expect(r.midi).toBe(83);
  });
  it('points near a white-key edge are flagged ambiguous', () => {
    // exactly near boundary between C and D in the low (white) zone
    const boundary = 1 / 14;
    const r = mapPianoPoint(boundary - 0.001, 0.9, 60, 83);
    expect(r.ambiguous).toBe(true);
  });
  it('centre of a white key is not ambiguous', () => {
    const r = mapPianoPoint(0.5 / 14, 0.9, 60, 83);
    expect(r.ambiguous).toBe(false);
    expect(r.confidence).toBeGreaterThan(0.8);
  });
  it('out-of-area points return null', () => {
    expect(mapPianoPoint(-0.1, 0.5, 60, 83).midi).toBeNull();
    expect(mapPianoPoint(0.5, 1.2, 60, 83).midi).toBeNull();
  });
  it('full 88 range: leftmost white is A0 (21)', () => {
    const r = mapPianoPoint(0.005, 0.9, 21, 108);
    expect(r.midi).toBe(21);
  });
  it('octave shifting clamps inside the piano', () => {
    const [s, e] = shiftRangeByOctaves(96, 107, 3);
    expect(e).toBeLessThanOrEqual(108);
    expect(s).toBeGreaterThanOrEqual(21);
  });
});
