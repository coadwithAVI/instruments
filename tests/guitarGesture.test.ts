import { describe, it, expect } from 'vitest';
import { GuitarPinchStrum } from '../src/lib/guitarGesture';
describe('restored guitar-only pinch strum', () => {
  it('requires aim, open, squeeze, then release before repeating', () => {
    const d = new GuitarPinchStrum();
    expect(d.feed('h','strum',.1,0).fired).toBeNull();
    d.feed('h','strum',1,30);
    expect(d.feed('h','strum',1,180).fired).toBeNull();
    expect(d.feed('h','strum',.1,200).fired).toBe('strum');
    expect(d.feed('h','strum',.1,240).fired).toBeNull();
    d.feed('h','strum',1,300);
    expect(d.feed('h','strum',.1,450).fired).toBe('strum');
  });
  it('supports either hand independently and ignores out-of-area gestures', () => {
    const d = new GuitarPinchStrum();
    d.feed('left','strum',1,0); d.feed('right','strum',1,0);
    expect(d.feed('left','strum',.1,180).fired).toBe('strum');
    expect(d.feed('right','strum',.1,180).fired).toBe('strum');
    d.clear(); d.feed('h',null,1,0);
    expect(d.feed('h',null,.1,180).fired).toBeNull();
  });
});
