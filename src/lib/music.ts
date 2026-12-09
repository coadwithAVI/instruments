/** Pure music-theory helpers. No DOM / audio dependencies — fully unit-testable. */

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

/** Scientific pitch notation: MIDI 60 = C4 (middle C), 69 = A4. */
export function midiToNoteName(midi: number): string {
  const m = Math.round(midi);
  const name = NOTE_NAMES[((m % 12) + 12) % 12];
  const octave = Math.floor(m / 12) - 1;
  return `${name}${octave}`;
}

/** Short name without octave, e.g. "C#" */
export function midiToPitchClassName(midi: number): string {
  const m = Math.round(midi);
  return NOTE_NAMES[((m % 12) + 12) % 12];
}

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function isBlackKey(midi: number): boolean {
  const pc = ((Math.round(midi) % 12) + 12) % 12;
  return [1, 3, 6, 8, 10].includes(pc);
}

/** 88-key piano range: A0 (21) to C8 (108). */
export const PIANO_LOW = 21;
export const PIANO_HIGH = 108;

export function clampMidi(midi: number): number {
  return Math.max(PIANO_LOW, Math.min(PIANO_HIGH, Math.round(midi)));
}

/** All white-key midis in [start, end] inclusive. */
export function whiteKeysInRange(start: number, end: number): number[] {
  const out: number[] = [];
  for (let m = start; m <= end; m++) if (!isBlackKey(m)) out.push(m);
  return out;
}

export function countWhiteKeys(start: number, end: number): number {
  return whiteKeysInRange(start, end).length;
}

/** Distance from a midi note to the nearest selected chord/pitch class — used for labels only. */
export function pitchClassOf(midi: number): number {
  return ((Math.round(midi) % 12) + 12) % 12;
}
