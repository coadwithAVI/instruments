import { pressLineFor, type Pt } from '../lib/gestures';
import { useMemo, useRef, useEffect, useState } from 'react';
import { isBlackKey, midiToNoteName, whiteKeysInRange } from '../lib/music';
import { PIANO_VIEW_PRESETS } from '../lib/pianoKeyMap';

interface Props {
  cameraStream: MediaStream | null;
  playArea: { x: number; y: number; w: number; h: number };
  hands: Pt[][];
  targets: { midi?: number | null; ambiguous: boolean }[];
  gesture: 'pinch' | 'motion';
  sensitivity: number;
  rangeStart: number;
  rangeEnd: number;
  activeMidis: Set<number>;
  targetMidi: number | null;
  ambiguousMidi: number | null;
  onKeyDown: (midi: number) => void;
  onPreset: (presetId: string) => void;
  presetId: string;
  onShift: (octaves: number) => void;
}

export default function PianoView({ gesture, cameraStream, playArea, hands, targets, sensitivity, rangeStart, rangeEnd, activeMidis, targetMidi, ambiguousMidi, onKeyDown, onPreset, presetId, onShift }: Props) {
  const handVideo = useRef<HTMLVideoElement>(null);
  const [showCameraLayer, setShowCameraLayer] = useState(true);
  useEffect(() => {
    const video = handVideo.current;
    if (!video) return;
    video.srcObject = cameraStream;
    if (cameraStream) void video.play().catch(() => undefined);
    return () => { video.srcObject = null; };
  }, [cameraStream, showCameraLayer]);
  const whites = useMemo(() => whiteKeysInRange(rangeStart, rangeEnd), [rangeStart, rangeEnd]);
  const nW = whites.length;
  const full88 = rangeStart === 21 && rangeEnd === 108;
  const targetNotes = new Set(targets.filter(t => !t.ambiguous).map(t => t.midi));
  if (targetMidi != null) targetNotes.add(targetMidi);

  const blacks: { midi: number; leftPct: number }[] = [];
  whites.forEach((wm, i) => {
    const b = wm + 1;
    if (b <= rangeEnd && isBlackKey(b)) blacks.push({ midi: b, leftPct: ((i + 1) / nW) * 100 });
  });

  const press = (midi: number) => (e: React.PointerEvent) => { e.preventDefault(); onKeyDown(midi); };
  const gliss = (midi: number) => (e: React.PointerEvent) => { if (e.buttons === 1) onKeyDown(midi); };

  return (
    <div>
      <div className="piano-ctrls">
        <div className="btnrow" role="group" aria-label="Piano range">
          {Object.values(PIANO_VIEW_PRESETS).map((p) => (
            <button key={p.id} className={`btn sm ${presetId === p.id ? 'primary' : ''}`} onClick={() => onPreset(p.id)} aria-pressed={presetId === p.id}>
              {p.label}
            </button>
          ))}
        </div>
        <div className="btnrow">
          <button className="btn sm" onClick={() => onShift(-1)} disabled={presetId === 'full88'} aria-label="Shift playing range down one octave">◀ Octave</button>
          <span className="chip" aria-live="polite">Playing range: <strong>{midiToNoteName(rangeStart)} – {midiToNoteName(rangeEnd)}</strong></span>
          <button className="btn sm" onClick={() => onShift(1)} disabled={presetId === 'full88'} aria-label="Shift playing range up one octave">Octave ▶</button>
        </div>
      </div>

      <label className="small"><input type="checkbox" checked={showCameraLayer} onChange={e => setShowCameraLayer(e.target.checked)} /> Show my camera image over the keys (hand outlines stay visible)</label>
      <div className="piano-overview" aria-label="Complete 88-key piano overview; cyan marks playing range">
        {Array.from({length: 88}, (_, i) => i + 21).map(m => <button key={m}
          title={midiToNoteName(m)} aria-label={`Overview ${midiToNoteName(m)}`}
          className={`${isBlackKey(m) ? 'overview-black' : ''} ${m >= rangeStart && m <= rangeEnd ? 'in-range' : ''} ${activeMidis.has(m) ? 'sounding' : ''}`}
          onPointerDown={press(m)} />)}
      </div>
      <p className="small muted">All 88 keys: A0 → C8 · cyan = active camera range. The playable keyboard below always fits your screen.</p>
      <div className="piano-scroll">
        <div className="piano-inner" style={{ width: '100%' }} role="group" aria-label="Piano keyboard">
          <div style={{ display: 'flex', height: '100%' }}>
            {whites.map((m) => {
              const isC = m % 12 === 0;
              return (
                <button
                  key={m}
                  className={`white-key ${activeMidis.has(m) ? 'active' : ''} ${targetNotes.has(m) ? 'target' : ''}`}
                  onPointerDown={press(m)} onPointerEnter={gliss(m)}
                  aria-label={`Piano key ${midiToNoteName(m)}`}
                >
                  {(isC || activeMidis.has(m) || targetNotes.has(m)) && <span className="klabel">{midiToNoteName(m)}</span>}
                </button>
              );
            })}
          </div>
          {blacks.map(({ midi, leftPct }) => (
            <button
              key={midi}
              className={`black-key ${activeMidis.has(midi) ? 'active' : ''} ${targetNotes.has(midi) ? 'target' : ''}`}
              style={{ left: `${leftPct}%`, width: `${(0.62 / nW) * 100}%` }}
              onPointerDown={press(midi)} onPointerEnter={gliss(midi)}
              aria-label={`Piano key ${midiToNoteName(midi)}`}
            >
              {(activeMidis.has(midi) || targetNotes.has(midi)) && <span className="klabel">{midiToNoteName(midi)}</span>}
            </button>
          ))}
          {showCameraLayer && cameraStream && <div className="piano-camera-layer" aria-label="Live mirrored camera over keys">
            <video ref={handVideo} playsInline muted style={{
              position: 'absolute', width: `${100 / playArea.w}%`, height: `${100 / playArea.h}%`,
              left: `${-100 * playArea.x / playArea.w}%`, top: `${-100 * playArea.y / playArea.h}%`,
              objectFit: 'fill', transform: 'scaleX(-1)', maxWidth: 'none',
            }} />
          </div>}
          <svg className="piano-hands" viewBox="0 0 1000 250" preserveAspectRatio="none" aria-label="Live mirrored hand skeletons over piano keys">
            {hands.map((hand, hi) => <g key={hi}>
              {[[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[0,17]].map((chain, ci) =>
                <polyline key={ci} points={chain.map(i => `${hand[i].x * 1000},${hand[i].y * 250}`).join(' ')} />)}
              {hand.map((p, i) => <circle key={i} cx={p.x * 1000} cy={p.y * 250} r={[4,8,12,16,20].includes(i) ? 6 : 3} />)}
            </g>)}
          </svg>
          {gesture === 'motion' && <div className="press-line-hint" style={{ top: `${pressLineFor(sensitivity) * 100}%` }}><span>camera tap zone — push fingertips below this line</span></div>}
        </div>
      </div>
      <p className="muted small" style={{ marginTop: 10 }}>
        The overview always shows <strong>all 88 keys (A0–C8)</strong>. {full88 ? 'All 88 are playable below.' : 'The enlarged keyboard below shows your selected range.'} Use the range buttons to zoom in.
        With the camera, your calibration area stretches across the visible range above; aim a fingertip at a key
        (cyan outline = targeted key), then {gesture === 'pinch' ? <strong>pinch thumb + index</strong> : <strong>tap down past the dashed line</strong>} to play it. Open/lift to repeat. Hovering alone never plays.
        {ambiguousMidi != null && <> A fingertip is <strong>between keys</strong> right now — the app waits instead of guessing.</>}
        {' '}Mouse/touch: click or drag across keys.
      </p>
    </div>
  );
}
