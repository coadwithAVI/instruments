/**
 * Piano geometry + fingertip -> key mapping (pure, testable).
 *
 * Coordinate convention (shared with the camera preview):
 *  - u: 0 = left edge of the calibration play-area, 1 = right edge (mirrored/display space)
 *  - v: 0 = top of the play-area, 1 = bottom
 * The visible piano range spans the full width (u) of the play-area.
 * Black keys occupy the top BLACK_ZONE fraction of v (as drawn on screen).
 */
import { PIANO_HIGH, PIANO_LOW, countWhiteKeys, isBlackKey, whiteKeysInRange } from './music';

export const BLACK_ZONE = 0.62;

export interface PianoMapResult {
  midi: number | null;
  /** True when the point is too close to a key boundary to be intentional. */
  ambiguous: boolean;
  /** 0..1 distance confidence: 1 = centre of a key, 0 = on a boundary. */
  confidence: number;
  isBlack: boolean;
}

/**
 * Map a point to a piano key inside the visible range [rangeStart, rangeEnd].
 * `boundaryMargin` (in white-key widths) marks points as ambiguous near edges.
 */
export function mapPianoPoint(
  u: number,
  v: number,
  rangeStart: number,
  rangeEnd: number,
  boundaryMargin = 0.09,
): PianoMapResult {
  if (u < 0 || u > 1 || v < 0 || v > 1) return { midi: null, ambiguous: false, confidence: 0, isBlack: false };
  const whites = whiteKeysInRange(rangeStart, rangeEnd);
  const nW = whites.length;
  if (nW === 0) return { midi: null, ambiguous: false, confidence: 0, isBlack: false };

  const xW = u * nW; // position in white-key units
  const wi = Math.min(nW - 1, Math.floor(xW));
  const frac = xW - wi; // 0..1 inside that white key
  const distToEdge = Math.min(frac, 1 - frac); // in white-key widths
  const ambiguousEdge = distToEdge < boundaryMargin;

  // Black key check: boundaries between white keys wi-1|wi and wi|wi+1.
  if (v <= BLACK_ZONE) {
    // Left boundary of white key wi: black key exists if wi-1 is a white and wi-1+1 is black.
    const candidates: { midi: number; centerW: number; distW: number }[] = [];
    const leftBlack = wi - 1 >= 0 && isBlackKey(whites[wi - 1] + 1) ? whites[wi - 1] + 1 : null;
    const rightBlack = wi + 1 < nW && isBlackKey(whites[wi] + 1) ? whites[wi] + 1 : null;
    if (leftBlack != null) candidates.push({ midi: leftBlack, centerW: wi, distW: Math.abs(xW - wi) });
    if (rightBlack != null) candidates.push({ midi: rightBlack, centerW: wi + 1, distW: Math.abs(xW - (wi + 1)) });
    // Black key half-width ~0.32 white widths, centred on boundary.
    const inBlack = candidates.find((c) => c.distW <= 0.32);
    if (inBlack) {
      const conf = 1 - inBlack.distW / 0.32;
      const ambiguous = conf < boundaryMargin / 0.32 + 0.15;
      return { midi: inBlack.midi, ambiguous, confidence: Math.max(0, Math.min(1, conf)), isBlack: true };
    }
  }

  const midi = whites[wi];
  return {
    midi,
    ambiguous: ambiguousEdge && frac > 0.001 && frac < 0.999,
    confidence: Math.min(1, distToEdge / 0.5),
    isBlack: false,
  };
}

/** Clamp/shift a visible range so it stays inside the 88 keys. Returns [start,end]. */
export function clampRange(start: number, end: number): [number, number] {
  let s = Math.max(PIANO_LOW, Math.min(PIANO_HIGH, Math.round(start)));
  let e = Math.max(PIANO_LOW, Math.min(PIANO_HIGH, Math.round(end)));
  if (e < s) [s, e] = [e, s];
  return [s, e];
}

/** Snap a range start to a C (so octave views line up) — moves by whole octaves. */
export function snapStartToC(start: number): number {
  const pc = ((start % 12) + 12) % 12; // C = 0
  return start - pc;
}

export interface PianoViewPreset {
  id: string;
  label: string;
  start: number;
  end: number;
}

/** Preset visible ranges. Hand mapping always uses the *visible* range. */
export const PIANO_VIEW_PRESETS: Record<string, PianoViewPreset> = {
  full88: { id: 'full88', label: 'Full 88 keys', start: PIANO_LOW, end: PIANO_HIGH },
  threeOct: { id: 'threeOct', label: '3 octaves (C3–B5)', start: 48, end: 83 },
  twoOct: { id: 'twoOct', label: '2 octaves (C4–B5)', start: 60, end: 83 },
  oneOct: { id: 'oneOct', label: '1 octave (C4–B5→C4–B4)', start: 60, end: 71 },
};

PIANO_VIEW_PRESETS.oneOct = { id: 'oneOct', label: '1 octave (C4–B4)', start: 60, end: 71 };

export function shiftRangeByOctaves(start: number, end: number, octaves: number): [number, number] {
  const len = end - start;
  let s = start + octaves * 12;
  s = Math.max(PIANO_LOW, Math.min(PIANO_HIGH - len, s));
  return [s, s + len];
}

export function rangeWhiteCount(start: number, end: number): number {
  return countWhiteKeys(start, end);
}
