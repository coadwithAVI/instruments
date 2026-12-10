import { describe, expect, it } from 'vitest';
import { AirPianoPressDetector, FINGERTIP_INDICES, type Pt } from '../src/lib/gestures';
const hand = (): Pt[] => {
  const lm = Array.from({length:21}, () => ({x:.5,y:.5}));
  lm[5]={x:.4,y:.5}; lm[17]={x:.6,y:.5};
  for (const tip of FINGERTIP_INDICES) lm[tip]={x:.5,y:.3};
  return lm;
};
describe('independent air-piano presses', () => {
  it('plays ten fingers together with no pinch or shared cooldown', () => {
    const d = new AirPianoPressDetector();
    for (const h of ['left','right']) for (const tip of FINGERTIP_INDICES) {
      const lm=hand();
      expect(d.feed(`${h}-${tip}`,lm,tip,0,5)).toBe(false);
      lm[tip].y+=.06;
      expect(d.feed(`${h}-${tip}`,lm,tip,60,5)).toBe(true);
      expect(d.feed(`${h}-${tip}`,lm,tip,90,5)).toBe(false);
    }
  });
  it('requires lifting before a repeated note; allows quick repetitions', () => {
    const d=new AirPianoPressDetector(); const lm=hand();
    d.feed('index',lm,8,0,5); lm[8].y=.36;
    expect(d.feed('index',lm,8,60,5)).toBe(true);
    expect(d.feed('index',lm,8,180,5)).toBe(false);
    lm[8].y=.3; expect(d.feed('index',lm,8,220,5)).toBe(false);
    lm[8].y=.36; expect(d.feed('index',lm,8,280,5)).toBe(true);
  });
  it('hovering, slow creep and whole-hand translation never fire', () => {
    const d=new AirPianoPressDetector();
    for(let i=0;i<30;i++) {
      const lm=hand(); lm[8].y+=i*.001;
      expect(d.feed('slow',lm,8,i*100,5)).toBe(false);
      const translated=hand().map(p=>({x:p.x,y:p.y+i*.008}));
      expect(d.feed('palm',translated,8,i*30,5)).toBe(false);
    }
  });
  it('reacquisition and tiny hands start silently', () => {
    const d=new AirPianoPressDetector(); const lm=hand();
    d.feed('i',lm,8,0,5); lm[8].y=.4;
    expect(d.feed('i',lm,8,600,5)).toBe(false);
    d.release('i'); expect(d.feed('i',lm,8,650,5)).toBe(false);
    lm[17]=lm[5]; expect(d.feed('i',lm,8,700,5)).toBe(false);
  });
});
