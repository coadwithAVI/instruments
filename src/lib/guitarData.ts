/** Guitar data + mapping (pure, testable). Standard tuning E2 A2 D3 G3 B3 E4. */
import { midiToNoteName } from './music';

/** Strings indexed 0..5 from LOW E (thickest) to HIGH E (thinnest). */
export const OPEN_STRING_MIDI = [40, 45, 50, 55, 59, 64] as const;
export const STRING_NAMES_LOW_TO_HIGH = ['E2 · 6th', 'A2 · 5th', 'D3 · 4th', 'G3 · 3rd', 'B3 · 2nd', 'E4 · 1st'] as const;
export const MAX_FRETT = 15;

/** Note (midi + name) for string index 0=lowE..5=highE at a fret (0 = open). */
export function guitarNote(stringIndex: number, fret: number): { midi: number; name: string } {
  const midi = OPEN_STRING_MIDI[stringIndex] + fret;
  return { midi, name: midiToNoteName(midi) };
}

export interface ChordDef {
  id: string;
  name: string;
  /** frets per string, low->high; -1 = muted (do not play), 0 = open */
  frets: number[];
  fingering: string;
}

export const CHORDS: ChordDef[] = [
  { id: 'Em', name: 'E minor', frets: [0, 2, 2, 0, 0, 0], fingering: 'Ring + middle on A & D strings, 2nd fret' },
  { id: 'E', name: 'E major', frets: [0, 2, 2, 1, 0, 0], fingering: '…plus index on G string, 1st fret' },
  { id: 'Am', name: 'A minor', frets: [-1, 0, 2, 2, 1, 0], fingering: 'Low E muted · index B1, middle/ring D/G 2nd fret' },
  { id: 'A', name: 'A major', frets: [-1, 0, 2, 2, 2, 0], fingering: 'Low E muted · three fingers on D/G/B, 2nd fret' },
  { id: 'C', name: 'C major', frets: [-1, 3, 2, 0, 1, 0], fingering: 'Ring A3, middle D2, index B1' },
  { id: 'G', name: 'G major', frets: [3, 2, 0, 0, 0, 3], fingering: 'Middle A2, index low-E 3rd…classic 3-finger shape' },
  { id: 'D', name: 'D major', frets: [-1, -1, 0, 2, 3, 2], fingering: 'Index G2, ring B3, middle high-E 2nd' },
  { id: 'Dm', name: 'D minor', frets: [-1, -1, 0, 2, 3, 1], fingering: 'As D but index on high-E 1st fret' },
  { id: 'F', name: 'F major (easy)', frets: [1, 3, 3, 2, 1, 1], fingering: 'Simplified barre shape shown with dots' },
];

/** Midis actually played for a chord (muted strings skipped), low->high. */
export function chordMidis(chord: ChordDef): number[] {
  const out: number[] = [];
  chord.frets.forEach((f, s) => {
    if (f >= 0) out.push(OPEN_STRING_MIDI[s] + f);
  });
  return out;
}

/** Note names for a chord, low->high (only played strings). */
export function chordNoteNames(chord: ChordDef): string[] {
  return chordMidis(chord).map(midiToNoteName);
}

export interface GuitarMapResult {
  stringIndex: number; // 0 low .. 5 high
  fret: number;
  midi: number;
  name: string;
  ambiguous: boolean;
}

/**
 * Map a play-area point to string+fret.
 * u: 0 (left, nut) .. 1 (right, 15th fret). v: 0 (top = high-E string) .. 1 (bottom = low-E).
 */
export function mapGuitarPoint(u: number, v: number, maxFret = MAX_FRETT): GuitarMapResult {
  const clampedU = Math.max(0, Math.min(0.9999, u));
  const clampedV = Math.max(0, Math.min(0.9999, v));
  // v row 0 (top) = high E (stringIndex 5)
  const rowFromTop = Math.floor(clampedV * 6);
  const stringIndex = 5 - rowFromTop;
  const rowFrac = clampedV * 6 - rowFromTop;
  const fretFloat = clampedU * (maxFret + 1); // cell 0 = open/nut area
  const fretCell = Math.floor(fretFloat);
  const fret = Math.min(maxFret, Math.max(0, fretCell - 0 >= 0 ? fretCell : 0));
  // Open string is the nut cell (very left strip). Frets 1..15 in cells 1..15.
  const actualFret = fretCell === 0 ? 0 : Math.min(maxFret, fretCell);
  const distToFretEdge = Math.min(fretFloat - fretCell, fretCell + 1 - fretFloat);
  const ambiguous = distToFretEdge < 0.08 || Math.min(rowFrac, 1 - rowFrac) < 0.07;
  const midi = OPEN_STRING_MIDI[stringIndex] + actualFret;
  return { stringIndex, fret: actualFret, midi, name: midiToNoteName(midi), ambiguous };
}
