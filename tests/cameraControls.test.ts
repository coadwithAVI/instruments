import { describe, expect, it } from 'vitest';
import { HandIdentityTracker, PinchPlayer, pinchRatio } from '../src/lib/cameraControls';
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
describe('beginner pinch playing', () => {
  it.each(['60','kick','snare','strum'])('plays %s only after open -> aim -> deliberate pinch', target => {
    const d = new PinchPlayer();
    expect(d.feed('left',target,.1,0).fired).toBeNull(); // arriving closed cannot play
    d.feed('left',target,1,30);
    expect(d.feed('left',target,1,180).fired).toBeNull(); // hovering cannot play
    expect(d.feed('left',target,.1,200).fired).toBe(target);
    expect(d.feed('left',target,.1,240).fired).toBeNull();
    d.feed('left',target,1,300);
    expect(d.feed('left',target,.1,450).fired).toBe(target);
  });
  it('rejects ambiguous/outside targets and a target changed during pinch', () => {
    const d = new PinchPlayer();
    d.feed('h','60',1,0);
    expect(d.feed('h',null,.1,150).fired).toBeNull();
    d.feed('h','60',1,200);
    expect(d.feed('h','61',.1,350).fired).toBeNull();
  });
  it('reacquiring an already closed hand cannot trigger', () => {
    const d = new PinchPlayer();
    d.feed('h','60',1,0);
    expect(d.feed('h','60',.1,500).fired).toBeNull();
    d.retain(new Set());
    expect(d.feed('h','60',.1,520).fired).toBeNull();
  });
  it('plays both piano hands independently even if detection order changes', () => {
    const tracker = new HandIdentityTracker();
    const d = new PinchPlayer();
    const first = tracker.assign([hand(.2),hand(.8)]);
    const note = (x: number) => String(mapPianoPoint(x,.5,48,83).midi);
    first.forEach(h => d.feed(h.id,note(h.landmarks[0].x),1,0));
    const second = tracker.assign([hand(.8),hand(.2)]);
    const fired = second.map(h => d.feed(h.id,note(h.landmarks[0].x),.1,180).fired);
    expect(fired).toEqual([note(.8),note(.2)]);
    expect(fired.every(Boolean)).toBe(true);
  });
  it('allows simultaneous kick and snare on separate hands', () => {
    const d = new PinchPlayer();
    const kick = drumZoneAt(.5,.8).pad;
    const snare = drumZoneAt(.15,.5).pad;
    d.feed('left',kick,1,0); d.feed('right',snare,1,0);
    expect(d.feed('left',kick,.1,180).fired).toBe('kick');
    expect(d.feed('right',snare,.1,180).fired).toBe('snare');
  });
  it('pinch scale is relative to palm width; tiny/incomplete hands are rejected', () => {
    const lm = hand(.5).landmarks;
    lm[5] = {x:.4,y:.5}; lm[17] = {x:.6,y:.5};
    lm[4] = {x:.5,y:.2}; lm[8] = {x:.52,y:.2};
    expect(pinchRatio(lm)).toBeCloseTo(.1);
    expect(pinchRatio([])).toBe(Infinity);
    expect(pinchRatio(hand(.5).landmarks)).toBe(Infinity);
  });
});

describe('pinch noise protection', () => {
  it('cooldown rejects a rapid second squeeze even if ratio jitters past release', () => {
    const d = new PinchPlayer();
    d.feed('h','60',1,0);
    expect(d.feed('h','60',.1,150).fired).toBe('60');
    d.feed('h','60',1,180);
    expect(d.feed('h','60',.1,210).fired).toBeNull();
    d.feed('h','60',1,300);
    expect(d.feed('h','60',.1,450).fired).toBe('60');
  });
});

describe('assisted target lock', () => {
  it.each(['61', null])('keeps the intentional locked note when pinching drifts into %s', next => {
    const d = new PinchPlayer();
    d.feed('h','60',1,0,5,{x:.5,y:.5});
    d.feed('h','60',1,140,5,{x:.5,y:.5});
    expect(d.feed('h',next,.4,180,5,{x:.53,y:.51}).fired).toBe('60');
    expect(d.feed('h',next,.4,210,5,{x:.53,y:.51}).fired).toBeNull();
  });
  it('does not keep a lock after a large jump or leaving the playing area', () => {
    const d = new PinchPlayer();
    d.feed('h','60',1,0,5,{x:.5,y:.5});
    expect(d.feed('h','70',.1,180,5,{x:.8,y:.5}).fired).toBeNull();
    d.clear();
    d.feed('h','60',1,0,5,{x:.99,y:.5});
    expect(d.feed('h',null,.1,180,5,{x:1.02,y:.5}).fired).toBeNull();
  });
});
