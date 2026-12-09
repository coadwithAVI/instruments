import { describe, it, expect } from 'vitest';
import { midiToNoteName, midiToFreq, isBlackKey, whiteKeysInRange, PIANO_LOW, PIANO_HIGH, clampMidi } from '../src/lib/music';

describe('music helpers', () => {
  it('names middle C and A4 correctly', () => {
    expect(midiToNoteName(60)).toBe('C4');
    expect(midiToNoteName(69)).toBe('A4');
    expect(midiToNoteName(21)).toBe('A0');
    expect(midiToNoteName(108)).toBe('C8');
    expect(midiToNoteName(61)).toBe('C#4');
    expect(midiToNoteName(40)).toBe('E2');
  });
  it('computes frequencies', () => {
    expect(midiToFreq(69)).toBeCloseTo(440);
    expect(midiToFreq(60)).toBeCloseTo(261.63, 1);
    expect(midiToFreq(81)).toBeCloseTo(880);
  });
  it('classifies black keys', () => {
    expect(isBlackKey(61)).toBe(true); // C#
    expect(isBlackKey(60)).toBe(false); // C
    expect(isBlackKey(64)).toBe(false); // E
  });
  it('88-key piano has 52 white keys between A0 and C8', () => {
    expect(whiteKeysInRange(PIANO_LOW, PIANO_HIGH)).toHaveLength(52);
  });
  it('clamps midi to piano range', () => {
    expect(clampMidi(0)).toBe(PIANO_LOW);
    expect(clampMidi(200)).toBe(PIANO_HIGH);
  });
});
