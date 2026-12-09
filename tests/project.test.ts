import { describe, it, expect } from 'vitest';
import { serializeProject, parseProject, validateProject, quantizeBeat, type ProjectData } from '../src/lib/project';
import { encodeWav, karplusStrongSamples } from '../src/lib/wav';

const sample: ProjectData = {
  app: 'hand-instruments', version: 1, name: 'Test loop', bpm: 112, beatsPerLoop: 4,
  quantize16: true, metronome: true, instrument: 'piano', volume: 0.8, sensitivity: 6,
  events: [
    { id: 'a', kind: 'piano', instrument: 'piano', beat: 0, velocity: 0.9, midi: 60, label: 'C4' },
    { id: 'b', kind: 'drum', instrument: 'drums', beat: 1.5, velocity: 0.8, pad: 'kick', label: 'Kick' },
    { id: 'c', kind: 'guitar-strum', instrument: 'guitar', beat: 2, velocity: 0.85, midis: [40, 47, 52] },
  ],
};

describe('project save/load', () => {
  it('round-trips through JSON unchanged', () => {
    const restored = parseProject(serializeProject(sample));
    expect(restored).toEqual(sample);
  });
  it('rejects foreign / corrupt files with clear errors', () => {
    expect(() => parseProject('not json')).toThrow(/not valid JSON/);
    expect(() => parseProject('{"app":"other","version":1}')).toThrow(/does not look like/);
    expect(() => validateProject({ app: 'hand-instruments', version: 1, bpm: 9999, beatsPerLoop: 4, events: [] })).toThrow(/tempo/);
    expect(() => validateProject({ app: 'hand-instruments', version: 1, bpm: 100, beatsPerLoop: 4, events: [{ beat: 99, kind: 'piano' }] })).toThrow(/outside the loop/);
  });
  it('quantizes to 16ths and wraps into the loop', () => {
    expect(quantizeBeat(1.13, true, 4)).toBe(1.25);
    expect(quantizeBeat(1.13, false, 4)).toBe(1.13);
    expect(quantizeBeat(4.1, true, 4)).toBe(0);
    expect(quantizeBeat(3.97, true, 4)).toBe(0); // rounds to loop end -> wraps to 0
  });
});

describe('wav + karplus-strong', () => {
  it('encodes a valid RIFF/WAVE header', () => {
    const buf = encodeWav([new Float32Array([0, 0.5, -0.5])], 44100);
    const text = new TextDecoder().decode(new Uint8Array(buf, 0, 12));
    expect(text).toContain('RIFF');
    expect(text).toContain('WAVE');
    expect(buf.byteLength).toBe(44 + 3 * 2);
  });
  it('karplus-strong decays and is non-silent', () => {
    const s = karplusStrongSamples(440, 44100, 0.5);
    expect(s.length).toBe(22050);
    const early = Math.max(...Array.from(s.slice(0, 500)).map(Math.abs));
    const late = Math.max(...Array.from(s.slice(20000)).map(Math.abs));
    expect(early).toBeGreaterThan(0.1);
    expect(late).toBeLessThan(early);
  });
});

describe('event payload validation', () => {
  it('rejects invalid note and drum payloads before audio playback', () => {
    expect(() => validateProject({ ...sample, events: [{ ...sample.events[0], midi: 999999 }] })).toThrow(/MIDI/);
    expect(() => validateProject({ ...sample, events: [{ ...sample.events[1], pad: 'unknown' }] })).toThrow(/drum/);
    expect(() => validateProject({ ...sample, events: [{ ...sample.events[2], midis: [60, -1] }] })).toThrow(/strum/);
  });
});
