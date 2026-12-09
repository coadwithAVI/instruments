import { describe, it, expect } from 'vitest';
import { drumZoneAt, DRUM_ZONES } from '../src/lib/drumMap';

describe('drum zones', () => {
  it('kit has kick, snare, hi-hat, 3 toms, crash, ride — all labelled', () => {
    const ids = DRUM_ZONES.map((z) => z.id).sort();
    expect(ids).toEqual(['crash', 'floor', 'hihat', 'kick', 'ride', 'snare', 'tom1', 'tom2']);
    for (const z of DRUM_ZONES) expect(z.label.length).toBeGreaterThan(0);
  });
  it('centres hit their own pad', () => {
    for (const z of DRUM_ZONES) {
      expect(drumZoneAt(z.cu, z.cv).pad).toBe(z.id);
    }
  });
  it('gaps between zones hit nothing', () => {
    expect(drumZoneAt(0.5, 0.45).pad).toBeNull(); // between toms and kick
  });
  it('border points are ambiguous (no guessing)', () => {
    const r = drumZoneAt(0.36, 0.7); // exactly on kick left edge
    expect(r.ambiguous).toBe(true);
    expect(r.pad).toBeNull();
  });
  it('outside the play area hits nothing', () => {
    expect(drumZoneAt(1.5, 0.5).pad).toBeNull();
  });
});
