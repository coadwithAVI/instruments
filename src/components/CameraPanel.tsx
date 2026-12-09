import { useCallback, useEffect, useRef, useState } from 'react';
import { HandLandmarkerService, describeCameraError, type TrackedHand } from '../lib/handTracking';
import { FINGERTIP_INDICES, isFingerExtended, lerpPt, type Pt } from '../lib/gestures';

export interface CameraFrame {
  hands?: TrackedHand[];
  pointer?: { pt: Pt; down: boolean } | null;
  now: number;
}

interface Props {
  onStream: (stream: MediaStream | null) => void;
  onFrame: (f: CameraFrame) => void;
  playArea: { x: number; y: number; w: number; h: number };
  onPlayAreaChange: (a: { x: number; y: number; w: number; h: number }) => void;
  sensitivity: number;
  onSensitivityChange: (n: number) => void;
  calibrationLabel: string;
}

const CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];
const FINGERTIPS = new Set<number>(FINGERTIP_INDICES);

type Corner = 'tl' | 'tr' | 'bl' | 'br';

export default function CameraPanel({ onStream, onFrame, playArea, onPlayAreaChange, sensitivity, onSensitivityChange, calibrationLabel }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const trackerRef = useRef<HandLandmarkerService | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const smoothedRef = useRef(new Map<string, Pt>());
  const handsRef = useRef<TrackedHand[]>([]);
  const pointerRef = useRef<{ pt: Pt; down: boolean } | null>(null);
  const dragRef = useRef<Corner | null>(null);
  const onFrameRef = useRef(onFrame);
  onFrameRef.current = onFrame;
  const sensitivityRef = useRef(sensitivity);
  sensitivityRef.current = sensitivity;

  const [cameraOn, setCameraOn] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [modelError, setModelError] = useState('');
  const [handsSeen, setHandsSeen] = useState(0);

  const draw = useCallback((hands: TrackedHand[], pointer: { pt: Pt; down: boolean } | null) => {
    const canvas = canvasRef.current; const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const W = wrap.clientWidth; const H = wrap.clientHeight;
    if (W === 0 || H === 0) return;
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, W, H);

    const area = { x: playArea.x * W, y: playArea.y * H, w: playArea.w * W, h: playArea.h * H };
    ctx.save();
    ctx.strokeStyle = 'rgba(255,176,32,0.95)'; ctx.lineWidth = 2; ctx.setLineDash([8, 5]);
    ctx.strokeRect(area.x, area.y, area.w, area.h);
    ctx.restore();

    for (const hand of hands) {
      const lm = hand.landmarks;
      ctx.strokeStyle = 'rgba(34,211,238,0.85)'; ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (const [a, b] of CONNECTIONS) {
        const pa = lm[a]; const pb = lm[b];
        if (!pa || !pb) continue;
        ctx.moveTo(pa.x * W, pa.y * H); ctx.lineTo(pb.x * W, pb.y * H);
      }
      ctx.stroke();
      lm.forEach((p, i) => {
        const isTip = FINGERTIPS.has(i);
        ctx.beginPath();
        ctx.arc(p.x * W, p.y * H, isTip ? 8 : 4, 0, Math.PI * 2);
        if (isTip) {
          const ext = isFingerExtended(lm, i);
          ctx.fillStyle = ext ? '#ffb020' : 'rgba(255,255,255,0.25)';
          ctx.fill();
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
        } else {
          ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fill();
        }
      });
      const wrist = lm[0];
      if (wrist) {
        ctx.fillStyle = 'rgba(10,15,34,0.85)';
        ctx.font = 'bold 12px system-ui';
        const label = `${hand.handedness === 'Unknown' ? 'Hand' : hand.handedness + ' hand'} · ${hand.id ?? ''}`;
        ctx.fillText(label, Math.min(W - 90, Math.max(4, wrist.x * W)), Math.max(14, wrist.y * H - 10));
      }
    }

    if (pointer) {
      ctx.beginPath();
      ctx.arc(pointer.pt.x * W, pointer.pt.y * H, pointer.down ? 11 : 8, 0, Math.PI * 2);
      ctx.fillStyle = pointer.down ? '#22d3ee' : 'rgba(34,211,238,0.55)';
      ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    }
  }, [playArea]);

  const drawRef = useRef(draw);
  drawRef.current = draw;

  const [trackingFps, setTrackingFps] = useState(0);
  const loop = useCallback(() => {
    let lastVideoTime = -1;
    let lastDetect = -Infinity;
    let lastPaint = performance.now();
    let statsAt = lastPaint;
    let detections = 0;
    let latest: TrackedHand[] = [];
    const tick = (now: number) => {
      const video = videoRef.current; const tracker = trackerRef.current;
      if (video && tracker?.state === 'ready') {
        // Never run expensive synchronous inference twice for the same video frame.
        if (video.readyState >= 2 && video.currentTime !== lastVideoTime && now-lastDetect >= 30) {
          lastVideoTime = video.currentTime; lastDetect = now;
          latest = tracker.detect(video);
          detections++;
          setHandsSeen(prev => prev === latest.length ? prev : latest.length);
        }
        // Exponential interpolation on every animation frame, independent of inference cadence.
        const dt = Math.min(50, Math.max(1, now-lastPaint));
        const alpha = 1-Math.exp(-dt / (20 + (10-sensitivityRef.current)*3));
        const seen = new Set<string>();
        const hands = latest.map(h => ({...h, rawLandmarks: h.landmarks,
          landmarks: h.landmarks.map((p, i) => {
            const key = `${h.id}-${i}`; seen.add(key);
            const prev = smoothedRef.current.get(key);
            const next = prev ? lerpPt(prev, p, alpha) : p;
            smoothedRef.current.set(key, next); return next;
          })}));
        for (const key of smoothedRef.current.keys()) if (!seen.has(key)) smoothedRef.current.delete(key);
        handsRef.current = hands;
        drawRef.current(hands, pointerRef.current);
        onFrameRef.current({hands, now});
        if (now-statsAt >= 1000) {
          setTrackingFps(Math.round(detections*1000/(now-statsAt)));
          statsAt = now; detections = 0;
        }
      }
      lastPaint = now;
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const startCamera = async () => {
    setError(''); setModelError(''); setLoading(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('This browser does not expose camera access (mediaDevices is unavailable). Use Mouse / Touch mode, or try Chrome/Edge/Safari over https or localhost.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60, max: 60 }, facingMode: 'user' },
        audio: false,
      });
      streamRef.current = stream;
      onStream(stream);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      setCameraOn(true);
      // Load tracking model (downloads library+model once; video never uploads).
      if (!trackerRef.current) trackerRef.current = new HandLandmarkerService();
      try {
        await trackerRef.current.load();
      } catch (e) {
        setModelError(`Hand-tracking model could not be loaded (${e instanceof Error ? e.message : 'network error'}). The camera view still works and Mouse / Touch play is available below. Check your connection and try again.`);
      }
      loop();
    } catch (e) {
      setError(describeCameraError(e));
    } finally {
      setLoading(false);
    }
  };

  const stopCamera = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    onStream(null);
    if (videoRef.current) videoRef.current.srcObject = null;
    handsRef.current = [];
    smoothedRef.current.clear();
    setHandsSeen(0);
    setCameraOn(false);
    onFrameRef.current({ hands: [], now: performance.now() });
  };

  useEffect(() => () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    trackerRef.current?.dispose();
  }, []);

  // redraw skeleton when calibration box / pointer changes while camera off
  useEffect(() => { draw(handsRef.current, pointerRef.current); }, [draw]);

  const relPt = (e: React.PointerEvent): Pt => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0.5, y: 0.5 };
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const pt = relPt(e);
    if (dragRef.current) {
      const c = dragRef.current;
      const a = { ...playArea };
      const min = 0.3;
      if (c.includes('l')) { const nx = Math.max(0, Math.min(pt.x, a.x + a.w - min)); a.w = a.x + a.w - nx; a.x = nx; }
      if (c.includes('r')) { a.w = Math.max(min, Math.min(1 - a.x, pt.x - a.x)); }
      if (c.includes('t')) { const ny = Math.max(0, Math.min(pt.y, a.y + a.h - min)); a.h = a.y + a.h - ny; a.y = ny; }
      if (c.includes('b')) { a.h = Math.max(min, Math.min(1 - a.y, pt.y - a.y)); }
      onPlayAreaChange(a);
      return;
    }
    const down = e.buttons === 1;
    pointerRef.current = { pt, down };
    draw(handsRef.current, pointerRef.current);
    onFrameRef.current({ pointer: pointerRef.current, now: performance.now() });
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (dragRef.current) return;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    const pt = relPt(e);
    pointerRef.current = { pt, down: true };
    draw(handsRef.current, pointerRef.current);
    onFrameRef.current({ pointer: pointerRef.current, now: performance.now() });
  };

  const onPointerUp = () => {
    dragRef.current = null;
    if (pointerRef.current) {
      pointerRef.current = { ...pointerRef.current, down: false };
      draw(handsRef.current, pointerRef.current);
      onFrameRef.current({ pointer: pointerRef.current, now: performance.now() });
    }
  };

  const startDrag = (corner: Corner) => (e: React.PointerEvent) => {
    e.stopPropagation(); e.preventDefault();
    dragRef.current = corner;
  };

  const sensLabel = sensitivity <= 3 ? 'Low — needs bigger, firmer gestures' : sensitivity <= 7 ? 'Steady — balanced' : 'High — light, quick gestures';

  return (
    <div>
      <div className="btnrow" style={{ marginBottom: 10 }}>
        {!cameraOn ? (
          <button className="btn primary" onClick={startCamera} disabled={loading}>
            {loading ? 'Starting camera…' : '📷 Start camera'}
          </button>
        ) : (
          <button className="btn danger" onClick={stopCamera}>⏹ Stop camera</button>
        )}
        <button className="btn sm ghost" onClick={() => onPlayAreaChange({ x: 0.08, y: 0.1, w: 0.84, h: 0.8 })}>Reset playing area</button>
        <span className="chip" aria-live="polite">{cameraOn ? (loading ? 'Camera on · loading hand model…' : modelError ? 'Camera on · tracking unavailable' : `${handsSeen} hand${handsSeen === 1 ? '' : 's'} · ${trackingFps} tracking FPS`) : 'Camera off · mouse/touch pad ready'}</span>
      </div>

      {error && <div className="alert err" role="alert">⚠️ {error}</div>}
      {modelError && <div className="alert warn" role="alert">⚠️ {modelError}</div>}

      <div
        ref={wrapRef}
        className="cam-wrap"
        onPointerMove={onPointerMove}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
        aria-label="Camera preview and mouse touch pad. Move the mouse here to position a fingertip; press and hold to tap."
      >
        <video ref={videoRef} playsInline muted />
        {!cameraOn && (
          <div className="cam-placeholder" aria-hidden="true">
            <div style={{ fontSize: 42 }}>🖐️</div>
            <div><strong>Camera is off.</strong><br />This preview is still a touch pad — move your mouse here to aim,<br />press &amp; hold to tap/press. Or start the camera to play hands-free.</div>
          </div>
        )}
        <canvas ref={canvasRef} />
        <div className="cal-box" style={{ left: `${playArea.x * 100}%`, top: `${playArea.y * 100}%`, width: `${playArea.w * 100}%`, height: `${playArea.h * 100}%` }}>
          <span className="cal-tag">{calibrationLabel}</span>
          <span className="cal-handle" style={{ left: 0, top: 0 }} onPointerDown={startDrag('tl')} aria-label="Drag corner to resize playing area" />
          <span className="cal-handle" style={{ left: '100%', top: 0 }} onPointerDown={startDrag('tr')} aria-label="Drag corner to resize playing area" />
          <span className="cal-handle" style={{ left: 0, top: '100%' }} onPointerDown={startDrag('bl')} aria-label="Drag corner to resize playing area" />
          <span className="cal-handle" style={{ left: '100%', top: '100%' }} onPointerDown={startDrag('br')} aria-label="Drag corner to resize playing area" />
        </div>
      </div>

      <p className="small muted" style={{ marginTop: 8 }}>
        🔒 <strong style={{ color: 'var(--text)' }}>Private by design:</strong> video is processed only in this browser tab and is never uploaded or saved.
        Turn the camera off anytime with <strong>Stop camera</strong> (the browser tab light goes off too), or close the tab.
      </p>
      <p className="small muted">
        <strong style={{ color: 'var(--text)' }}>Calibration:</strong> drag the orange corners so the box covers where your hands will play.
        Everything inside the box maps onto the instrument — the box, the hand dots and the instrument all use this same mirrored view.
      </p>

      <div className="ctl" style={{ marginTop: 10 }}>
        <label htmlFor="sens">Gesture sensitivity — {sensitivity}/10 · {sensLabel}</label>
        <input id="sens" type="range" min={1} max={10} step={1} value={sensitivity} onChange={(e) => onSensitivityChange(Number(e.target.value))} style={{ width: '100%' }} aria-describedby="sens-help" />
        <div id="sens-help" className="tiny muted">Low = big deliberate taps (few accidents). High = light taps for busy/fast playing. Includes smoothing + cooldowns against jitter and double-triggers.</div>
      </div>
    </div>
  );
}
