/** Drum-kit zones in play-area coordinates (u,v): 0..1, v=0 top. Pure + testable. */

export type DrumPadId = 'kick' | 'snare' | 'hihat' | 'tom1' | 'tom2' | 'floor' | 'crash' | 'ride';

export interface DrumZone {
  id: DrumPadId;
  label: string;
  hint: string;
  u0: number; u1: number; v0: number; v1: number;
  /** centre in u,v used to draw the kit diagram */
  cu: number; cv: number;
  /** radius in u units for drawing */
  r: number;
}

export const DRUM_ZONES: DrumZone[] = [
  { id: 'hihat', label: 'Hi-Hat', hint: 'small strokes, top-left', u0: 0.02, u1: 0.28, v0: 0.04, v1: 0.32, cu: 0.15, cv: 0.18, r: 0.11 },
  { id: 'crash', label: 'Crash', hint: 'big accent, top-right', u0: 0.71, u1: 0.99, v0: 0.02, v1: 0.29, cu: 0.85, cv: 0.15, r: 0.12 },
  { id: 'tom1', label: 'Tom 1', hint: 'high tom, centre-left', u0: 0.30, u1: 0.48, v0: 0.08, v1: 0.33, cu: 0.39, cv: 0.20, r: 0.085 },
  { id: 'tom2', label: 'Tom 2', hint: 'high tom, centre-right', u0: 0.52, u1: 0.70, v0: 0.08, v1: 0.33, cu: 0.61, cv: 0.20, r: 0.085 },
  { id: 'ride', label: 'Ride', hint: 'ping, mid-right', u0: 0.72, u1: 0.99, v0: 0.31, v1: 0.52, cu: 0.855, cv: 0.415, r: 0.10 },
  { id: 'snare', label: 'Snare', hint: 'backbeat, mid-left', u0: 0.03, u1: 0.29, v0: 0.37, v1: 0.65, cu: 0.16, cv: 0.51, r: 0.11 },
  { id: 'floor', label: 'Floor Tom', hint: 'low tom, right', u0: 0.71, u1: 0.98, v0: 0.55, v1: 0.82, cu: 0.845, cv: 0.685, r: 0.105 },
  { id: 'kick', label: 'Kick', hint: 'hand strike low-centre (no pedal needed)', u0: 0.36, u1: 0.64, v0: 0.58, v1: 0.99, cu: 0.50, cv: 0.785, r: 0.13 },
];

export function zoneById(id: DrumPadId): DrumZone {
  return DRUM_ZONES.find((z) => z.id === id) ?? DRUM_ZONES[0];
}

export interface DrumHit {
  pad: DrumPadId | null;
  ambiguous: boolean;
}

/** Which zone contains (u,v)? Points in gaps or within `margin` of a border are ambiguous/null. */
export function drumZoneAt(u: number, v: number, margin = 0.018): DrumHit {
  if (u < 0 || u > 1 || v < 0 || v > 1) return { pad: null, ambiguous: false };
  for (const z of DRUM_ZONES) {
    if (u >= z.u0 && u <= z.u1 && v >= z.v0 && v <= z.v1) {
      const dEdge = Math.min(u - z.u0, z.u1 - u, v - z.v0, z.v1 - v);
      if (dEdge < margin) return { pad: null, ambiguous: true };
      return { pad: z.id, ambiguous: false };
    }
  }
  return { pad: null, ambiguous: false };
}
