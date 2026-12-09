import { afterEach, describe, expect, it, vi } from 'vitest';
import { LoopEngine } from '../src/lib/loopEngine';

afterEach(() => vi.useRealTimers());
function setup(bpm = 120) {
  vi.useFakeTimers();
  let now = 0;
  const fired = vi.fn();
  const engine = new LoopEngine({ getCtxTime: () => now, onFireEvent: vi.fn(), onMetronome: vi.fn() });
  engine.onFireEventAt = fired;
  engine.bpm = bpm;
  return { engine, fired, advance: (seconds: number) => {
    for (let t = 0; t < seconds * 1000; t += 25) { now += 0.025; vi.advanceTimersByTime(25); }
  } };
}
describe('audio-clock loop transport', () => {
  it.each([60, 120, 180])('repeats a four-beat loop at %i BPM', bpm => {
    const {engine, fired, advance} = setup(bpm);
    engine.events = [{ id: 'n', beat: 0, kind: 'piano', instrument: 'piano', midi: 60, velocity: .8 }];
    engine.start();
    advance(engine.loopSec + .1);
    expect(fired.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(fired.mock.calls[1][1] - fired.mock.calls[0][1]).toBeCloseTo(4 * 60 / bpm);
    engine.stop();
  });
  it('rejects notes throughout count-in, then captures and quantizes', () => {
    const {engine, advance} = setup();
    const note = {kind: 'piano' as const, instrument: 'piano' as const, midi: 60, velocity: .8};
    engine.setRecordingCapture(true);
    advance(1.9); // lookahead has reached the bar line, actual clock has not
    expect(engine.recordEvent(note)).toBeNull();
    advance(.2);
    expect(engine.recordEvent(note)?.beat).toBe(.25);
    engine.stop();
    expect(engine.recordEvent(note)).toBeNull();
  });
});
