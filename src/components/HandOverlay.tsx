import { useEffect, useRef, useState } from 'react';
import type { Pt, PlayArea } from '../lib/gestures';

export default function HandOverlay({stream, area, hands}: {stream: MediaStream | null; area: PlayArea; hands: Pt[][]}) {
  const video = useRef<HTMLVideoElement>(null);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    el.srcObject = stream;
    if (stream) void el.play().catch(() => undefined);
    return () => { el.srcObject = null; };
  }, [stream, visible]);
  return <>
    <label className="guitar-overlay-toggle"><input type="checkbox" checked={visible} onChange={e=>setVisible(e.target.checked)} /> Camera over guitar</label>
    {visible && stream && <div className="piano-camera-layer"><video ref={video} playsInline muted style={{position:'absolute', width:`${100/area.w}%`, height:`${100/area.h}%`, left:`${-100*area.x/area.w}%`, top:`${-100*area.y/area.h}%`, objectFit:'fill', transform:'scaleX(-1)', maxWidth:'none'}} /></div>}
    <svg className="piano-hands" viewBox="0 0 1000 250" preserveAspectRatio="none" aria-label="Live hands over guitar">
      {hands.map((hand,hi)=><g key={hi}>
        {[[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[0,17]].map((chain,i)=><polyline key={i} points={chain.map(j=>`${hand[j].x*1000},${hand[j].y*250}`).join(' ')} />)}
        {hand.map((p,i)=><circle key={i} cx={p.x*1000} cy={p.y*250} r={i===8?6:3} />)}
      </g>)}
    </svg>
  </>;
}
