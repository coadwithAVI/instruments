/** Loop event types + project save/load (pure serialisation, testable). */

export type InstrumentId = 'piano' | 'guitar' | 'drums';
export type EventKind = 'piano' | 'guitar-note' | 'guitar-strum' | 'drum';

export interface LoopEvent {
  id: string;
  kind: EventKind;
  instrument: InstrumentId;
  /** beat position within the loop (0 .. beatsPerLoop) */
  beat: number;
  velocity: number; // 0..1
  midi?: number; // piano / guitar-note / (single guitar note)
  midis?: number[]; // guitar-strum snapshot
  pad?: string; // drum pad id
  label?: string; // display label captured at record time
}

export interface ProjectData {
  app: 'hand-instruments';
  version: 1;
  name: string;
  bpm: number;
  beatsPerLoop: number;
  quantize16: boolean;
  metronome: boolean;
  instrument: InstrumentId;
  volume: number;
  sensitivity: number;
  events: LoopEvent[];
}

export function makeEventId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Snap a beat to the nearest 16th note (0.25 beat) if quantization is on. */
export function quantizeBeat(beat: number, quantize16: boolean, beatsPerLoop: number): number {
  let b = beat;
  if (quantize16) b = Math.round(b * 4) / 4;
  // wrap into loop, guarding the exact end
  b = ((b % beatsPerLoop) + beatsPerLoop) % beatsPerLoop;
  if (quantize16 && Math.abs(b - beatsPerLoop) < 1e-9) b = 0;
  return Math.round(b * 1000) / 1000;
}

export function sortEvents(events: LoopEvent[]): LoopEvent[] {
  return [...events].sort((a, b) => a.beat - b.beat);
}

export function serializeProject(p: ProjectData): string {
  return JSON.stringify(p, null, 2);
}

function isNum(n: unknown): n is number { return typeof n === 'number' && Number.isFinite(n); }
function isStr(s: unknown): s is string { return typeof s === 'string'; }

export function validateProject(data: unknown): ProjectData {
  if (!data || typeof data !== 'object') throw new Error('Project file is not an object.');
  const d = data as Record<string, unknown>;
  if (d.app !== 'hand-instruments') throw new Error('This file does not look like a Hands-On Instruments project.');
  if (d.version !== 1) throw new Error(`Unsupported project version: ${String(d.version)} (expected 1).`);
  if (!isNum(d.bpm) || d.bpm < 30 || d.bpm > 300) throw new Error('Project has an invalid tempo (BPM).');
  if (!isNum(d.beatsPerLoop) || ![1, 2, 4, 8, 16, 32].includes(d.beatsPerLoop)) throw new Error('Project has an invalid loop length.');
  if (!Array.isArray(d.events)) throw new Error('Project is missing its note list.');
  if (d.events.length > 50000) throw new Error('Project has too many events (maximum 50000).');
  const events: LoopEvent[] = d.events.map((raw, i) => {
    if (!raw || typeof raw !== 'object') throw new Error(`Event #${i + 1} is malformed.`);
    const e = raw as Record<string, unknown>;
    if (!isNum(e.beat) || e.beat < 0 || e.beat >= (d.beatsPerLoop as number)) throw new Error(`Event #${i + 1} has a beat outside the loop.`);
    if (!['piano', 'guitar-note', 'guitar-strum', 'drum'].includes(String(e.kind))) throw new Error(`Event #${i + 1} has an unknown type.`);
    const validMidi = (n: unknown) => isNum(n) && Number.isInteger(n) && n >= 0 && n <= 127;
    if ((e.kind === 'piano' || e.kind === 'guitar-note') && !validMidi(e.midi)) {
      throw new Error(`Event #${i + 1} has an invalid MIDI note.`);
    }
    if (e.kind === 'guitar-strum' && (!Array.isArray(e.midis) || e.midis.length < 1 || e.midis.length > 6 || !e.midis.every(validMidi))) {
      throw new Error(`Event #${i + 1} has invalid strum notes.`);
    }
    if (e.kind === 'drum' && !['kick', 'snare', 'hihat', 'tom1', 'tom2', 'floor', 'crash', 'ride'].includes(String(e.pad))) {
      throw new Error(`Event #${i + 1} has an unknown drum pad.`);
    }
    return {
      id: isStr(e.id) ? e.id : makeEventId(),
      kind: e.kind as EventKind,
      instrument: (['piano', 'guitar', 'drums'].includes(String(e.instrument)) ? e.instrument : 'piano') as InstrumentId,
      beat: e.beat,
      velocity: isNum(e.velocity) ? Math.max(0.05, Math.min(1, e.velocity)) : 0.85,
      midi: isNum(e.midi) ? Math.round(e.midi) : undefined,
      midis: Array.isArray(e.midis) ? e.midis.filter(isNum).map(Math.round) : undefined,
      pad: isStr(e.pad) ? e.pad : undefined,
      label: isStr(e.label) ? e.label : undefined,
    };
  });
  return {
    app: 'hand-instruments',
    version: 1,
    name: isStr(d.name) && d.name.trim() ? d.name : 'Untitled loop',
    bpm: Math.round(d.bpm),
    beatsPerLoop: d.beatsPerLoop as number,
    quantize16: Boolean(d.quantize16),
    metronome: Boolean(d.metronome),
    instrument: (['piano', 'guitar', 'drums'].includes(String(d.instrument)) ? d.instrument : 'piano') as InstrumentId,
    volume: isNum(d.volume) ? Math.max(0, Math.min(1, d.volume)) : 0.8,
    sensitivity: isNum(d.sensitivity) ? Math.max(1, Math.min(10, d.sensitivity)) : 5,
    events: sortEvents(events),
  };
}

export function parseProject(json: string): ProjectData {
  let parsed: unknown;
  try { parsed = JSON.parse(json); } catch { throw new Error('That file is not valid JSON.'); }
  return validateProject(parsed);
}

export const BROWSER_STORAGE_KEY = 'hand-instruments:project-v1';

export function saveProjectToBrowser(p: ProjectData): void {
  localStorage.setItem(BROWSER_STORAGE_KEY, serializeProject(p));
}
export function loadProjectFromBrowser(): ProjectData | null {
  const raw = localStorage.getItem(BROWSER_STORAGE_KEY);
  if (!raw) return null;
  return parseProject(raw);
}
