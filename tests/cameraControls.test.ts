import { describe, expect, it } from 'vitest';
import { HandIdentityTracker } from '../src/lib/cameraControls';
import { mapPianoPoint } from '../src/lib/pianoKeyMap';
import { drumZoneAt } from '../src/lib/drumMap';
const hand = (x: number) => ({landmarks: Array.from({length:21}, () => ({x, y:.5}))});
describe('two-hand identities', () => {
  it('retains identity when MediaPipe reverses array order', () => {
    const tracker = new HandIdentityTracker();
    const first = tracker.assign([hand(.2),hand(.8)]);
    const next = tracker.assign([hand(.79),hand(.21)]);
    expect(next[0].id).toBe(first[1].id);
    expect(next[1].id).toBe(first[0].id);
  });
  it('does not inherit old gestures when hands vanish or overlap', () => {
    const tracker = new HandIdentityTracker();
    const first = tracker.assign([hand(.2),hand(.8)]);
    expect(tracker.assign([hand(.49),hand(.51)])).toEqual([]);
    const next = tracker.assign([hand(.2),hand(.8)]);
    expect(next.map(h => h.id)).not.toEqual(first.map(h => h.id));
    tracker.assign([]);
    expect(tracker.assign([hand(.2)])[0].id).not.toBe(next[0].id);
  });
});
