import { describe, it, expect } from 'vitest';
import { guitarNote, chordMidis, chordNoteNames, CHORDS, mapGuitarPoint } from '../src/lib/guitarData';

describe('guitar notes & chords', () => {
  it('open strings are E2 A2 D3 G3 B3 E4', () => {
    expect(guitarNote(0, 0).name).toBe('E2');
    expect(guitarNote(5, 0).name).toBe('E4');
    expect(guitarNote(1, 0).midi).toBe(45);
  });
  it('fret math: low-E 1st fret = F2', () => {
    expect(guitarNote(0, 1)).toEqual({ midi: 41, name: 'F2' });
  });
  it('Em chord plays E2 B2 E3 G3 B3 E4 (no muted strings)', () => {
    const em = CHORDS.find((c) => c.id === 'Em')!;
    expect(chordMidis(em)).toEqual([40, 47, 52, 55, 59, 64]);
    expect(chordNoteNames(em)).toEqual(['E2', 'B2', 'E3', 'G3', 'B3', 'E4']);
  });
  it('Am mutes the low-E string', () => {
    const am = CHORDS.find((c) => c.id === 'Am')!;
    expect(chordMidis(am)).toEqual([45, 52, 57, 60, 64]); // A2 E3 A3 C4 E4
    expect(am.frets[0]).toBe(-1);
  });
  it('every chord has 6 string entries within fret range', () => {
    for (const c of CHORDS) {
      expect(c.frets).toHaveLength(6);
      for (const f of c.frets) { expect(f).toBeGreaterThanOrEqual(-1); expect(f).toBeLessThanOrEqual(15); }
    }
  });
  it('mapGuitarPoint: top row = high-E, left cell = open', () => {
    const openHigh = mapGuitarPoint(0.01, 0.04);
    expect(openHigh.stringIndex).toBe(5);
    expect(openHigh.fret).toBe(0);
    expect(openHigh.name).toBe('E4');
    const lowE3 = mapGuitarPoint(0.24, 0.95); // fret cell 3 (3/(16)=0.1875..0.25), bottom row
    expect(lowE3.stringIndex).toBe(0);
    expect(lowE3.fret).toBe(3);
    expect(lowE3.name).toBe('G2');
  });
});
