import { DRUM_ZONES, zoneById, type DrumPadId } from '../lib/drumMap';

const COLORS: Record<DrumPadId, string> = {
  hihat: 'linear-gradient(180deg,#b45309,#78350f)',
  crash: 'linear-gradient(180deg,#d97706,#92400e)',
  ride: 'linear-gradient(180deg,#ca8a04,#713f12)',
  tom1: 'linear-gradient(180deg,#0f766e,#134e4a)',
  tom2: 'linear-gradient(180deg,#0e7490,#164e63)',
  floor: 'linear-gradient(180deg,#155e75,#083344)',
  snare: 'linear-gradient(180deg,#be185d,#831843)',
  kick: 'linear-gradient(180deg,#6d28d9,#4c1d95)',
};

interface Props {
  gesture: 'pinch' | 'motion';
  targets: {id: string; u: number; v: number; pad?: DrumPadId | null; ambiguous: boolean}[];
  activePads: Set<string>;
  targetPad: DrumPadId | null;
  onPad: (pad: DrumPadId) => void;
  showZones: boolean;
  onShowZones: (v: boolean) => void;
}

export default function DrumsView({ gesture, targets, activePads, targetPad, onPad, showZones, onShowZones }: Props) {
  return (
    <div>
      <div className="piano-ctrls">
        <span className="muted small">{gesture === 'pinch' ? 'Aim either index at a zone, hold briefly, then pinch thumb + index. Open to repeat. Both hands can play different drums.' : 'Strike downward with your index or a closed fist; lift to repeat. No kick pedal needed.'}</span>
        <label className="check"><input type="checkbox" checked={showZones} onChange={(e) => onShowZones(e.target.checked)} /> Show camera strike zones</label>
      </div>
      <div className="kit" role="group" aria-label="Drum kit">
        {showZones && DRUM_ZONES.map((z) => (
          <div key={z.id} className="zone-box" style={{ left: `${z.u0 * 100}%`, top: `${z.v0 * 100}%`, width: `${(z.u1 - z.u0) * 100}%`, height: `${(z.v1 - z.v0) * 100}%` }} />
        ))}
        {DRUM_ZONES.map((z) => {
          const w = z.id === 'kick' ? 26 : z.r * 190;
          return (
            <button
              key={z.id}
              className={`drum-pad ${activePads.has(z.id) ? 'active' : ''} ${targetPad === z.id || targets.some(t => t.pad === z.id && !t.ambiguous) ? 'target' : ''}`}
              style={{
                left: `${z.cu * 100}%`, top: `${z.cv * 100}%`,
                width: `${w}%`, aspectRatio: z.id === 'kick' ? '1.5 / 1' : '1 / 0.78',
                background: COLORS[z.id],
              }}
              onPointerDown={(e) => { e.preventDefault(); onPad(z.id); }}
              aria-label={`${z.label} drum — ${z.hint}`}
            >
              <span className="plabel">{z.label}</span>
              <span className="phint">{zoneById(z.id).hint.split('(')[0]}</span>
            </button>
          );
        })}
        {targets.map(t => <div key={t.id} className="drum-cursor" style={{left: `${t.u * 100}%`, top: `${t.v * 100}%`}} aria-hidden="true">⊕</div>)}
      </div>
      <p className="muted small" style={{ marginTop: 10 }}>
        Kit zones (same layout as the camera calibration area): Hi-Hat · Crash · Tom 1 · Tom 2 · Ride · Snare · Floor Tom · <strong>Kick</strong>.
        Cyan outline = the drum your hand is currently over. Mouse/touch: tap any drum.
      </p>
    </div>
  );
}
