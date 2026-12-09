import { describe, expect, it, vi } from 'vitest';
import { renderPianoNote } from '../src/lib/pianoVoice';

function audioMock() {
  const oscillators: any[] = [];
  const gains: any[] = [];
  const destination = {};
  const ctx = {
    sampleRate: 44100,
    createOscillator: () => {
      const o = { type: '', frequency: { setValueAtTime: vi.fn() }, connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), stop: vi.fn(), onended: null };
      oscillators.push(o); return o;
    },
    createGain: () => {
      const g = { gain: {setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn()}, connect: vi.fn(), disconnect: vi.fn() };
      gains.push(g); return g;
    },
  };
  return {ctx: ctx as unknown as BaseAudioContext, destination: destination as AudioNode, oscillators, gains};
}
describe('tuned piano voice and complete audio signal path', () => {
  it.each([[21, 27.5], [60, 261.6255653], [69, 440], [108, 4186.009045]])('MIDI %i has the correct fundamental', (midi, hz) => {
    const {ctx, destination, oscillators, gains} = audioMock();
    renderPianoNote(ctx, destination, midi, 2);
    expect(oscillators[0].frequency.setValueAtTime.mock.calls[0][0]).toBeCloseTo(hz, 5);
    oscillators.forEach((o, i) => {
      expect(o.connect).toHaveBeenCalledWith(gains[i]);
      expect(gains[i].connect).toHaveBeenCalledWith(destination);
      expect(o.frequency.setValueAtTime.mock.calls[0][0]).toBeCloseTo(hz * (i + 1), 4);
      expect(o.start).toHaveBeenCalledWith(2);
    });
  });
  it('rejects out-of-range/invalid pitches', () => {
    const {ctx, destination, oscillators} = audioMock();
    [NaN, 20, 109, 60.5].forEach(m => renderPianoNote(ctx, destination, m, 0));
    expect(oscillators).toHaveLength(0);
  });
});
