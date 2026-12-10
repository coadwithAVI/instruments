import HandOverlay from './HandOverlay';
import type { Pt, PlayArea } from '../lib/gestures';
import { CHORDS, MAX_FRETT, OPEN_STRING_MIDI, chordMidis, chordNoteNames, guitarNote, type ChordDef } from '../lib/guitarData';

interface Props {
  gesture: 'pinch' | 'swipe';
  onGesture: (gesture: 'pinch' | 'swipe') => void;
  cameraStream: MediaStream | null;
  playArea: PlayArea;
  hands: Pt[][];
  mode: 'chord' | 'free';
  onMode: (m: 'chord' | 'free') => void;
  chord: ChordDef;
  onChord: (c: ChordDef) => void;
  /** frets by string index 0=low..5=high; -1 muted, undefined = not set (free mode) */
  fretsByString: (number | undefined)[];
  strummedStrings: Set<number>;
  handFrets: (number | undefined)[];
  onCellClick: (stringIndex: number, fret: number) => void;
  onStrum: () => void;
  rightHanded: boolean;
  onRightHanded: (v: boolean) => void;
  lastStrumLabel: string;
}

const ROWS_TOP_TO_BOTTOM = [5, 4, 3, 2, 1, 0]; // high-E .. low-E
const INLAYS = new Set([3, 5, 7, 9, 15]);

export default function GuitarView(p: Props) {
  const played = chordMidis(p.chord);
  const names = chordNoteNames(p.chord);
  const cols = `64px repeat(${MAX_FRETT + 1}, 1fr)`;

  const displayFret = (s: number): number | undefined => {
    if (p.mode === 'chord') return p.chord.frets[s];
    return p.handFrets[s] ?? p.fretsByString[s];
  };

  return (
    <div>
      <label className="check">Guitar camera strum:
        <select value={p.gesture} onChange={e => p.onGesture(e.target.value as 'pinch' | 'swipe')}>
          <option value="pinch">Aim + pinch (restored)</option>
          <option value="swipe">Downward swipe</option>
        </select>
      </label>
      <p className="small muted">{p.gesture === 'pinch' ? 'Open thumb + index, hold inside the playing area briefly, then pinch to strum. Open fully to repeat. Chord mode works with either hand; Free mode uses the other hand to strum.' : 'Swipe your strumming hand downward inside the playing area, then lift to repeat. Either hand works in Chord mode.'}</p>
      <div className="piano-ctrls">
        <div className="btnrow" role="group" aria-label="Guitar mode">
          <button className={`btn sm ${p.mode === 'chord' ? 'primary' : ''}`} onClick={() => p.onMode('chord')} aria-pressed={p.mode === 'chord'}>Chord mode (easy)</button>
          <button className={`btn sm ${p.mode === 'free' ? 'primary' : ''}`} onClick={() => p.onMode('free')} aria-pressed={p.mode === 'free'}>Free fretting (camera hand)</button>
        </div>
        <label className="check">
          <input type="checkbox" checked={p.rightHanded} onChange={(e) => p.onRightHanded(e.target.checked)} />
          Right-handed (left hand frets, right hand strums)
        </label>
      </div>

      {p.mode === 'chord' ? (
        <div>
          <div className="btnrow" aria-label="Chords" style={{ marginBottom: 10 }}>
            {CHORDS.map((c) => (
              <button key={c.id} className={`btn sm chord-btn ${c.id === p.chord.id ? 'sel primary' : ''}`} onClick={() => p.onChord(c)} aria-pressed={c.id === p.chord.id}>
                {c.name}
              </button>
            ))}
          </div>
          <p className="small muted" style={{ marginTop: 0 }}>
            <strong style={{ color: 'var(--text)' }}>{p.chord.name}</strong> — {p.chord.fingering}. Notes: {names.join(' · ')}.
            Yellow dots = fretted · <span style={{ color: '#6ee7b7' }}>○</span> open string · <span style={{ color: '#fda4af' }}>✕</span> muted.
          </p>
        </div>
      ) : (
        <p className="small muted" style={{ marginTop: 0 }}>
          Camera: your <strong style={{ color: 'var(--text)' }}>fretting hand’s fingertips</strong> set each string’s fret (move a fingertip onto a string/fret in the
          calibration area). Clicking any cell also sets that string. Then strum. Yellow dot = pressed now.
        </p>
      )}

      <div className="fretboard" role="group" aria-label="Guitar fretboard, standard tuning, frets 0 to 15">
        <div className="fb-grid" style={{position: 'relative'}}>
          <div style={{position: 'absolute', left: 64, right: 0, top: 26, bottom: 0, pointerEvents: 'none'}}><HandOverlay stream={p.cameraStream} area={p.playArea} hands={p.hands} /></div>
          <div className="fb-row" style={{ gridTemplateColumns: cols }}>
            <div className="fb-label">String</div>
            {Array.from({ length: MAX_FRETT + 1 }, (_, f) => (
              <div key={f} className="fb-label" style={{ height: 26 }}>{f === 0 ? 'Open' : f}</div>
            ))}
          </div>
          {ROWS_TOP_TO_BOTTOM.map((s) => {
            const cur = displayFret(s);
            const fromHand = p.mode === 'free' && p.handFrets[s] != null;
            return (
              <div key={s} className="fb-row" style={{ gridTemplateColumns: cols }}>
                <div className="fb-label">{['E', 'A', 'D', 'G', 'B', 'e'][s]}<span style={{ opacity: .7, fontWeight: 600 }}> {guitarNote(s, 0).name}</span></div>
                {Array.from({ length: MAX_FRETT + 1 }, (_, f) => {
                  const isDot = cur === f && f > 0;
                  const isOpen = cur === 0 && f === 0;
                  const isMutedCell = f === 0 && cur === -1;
                  return (
                    <button
                      key={f}
                      className={`fb-cell ${f === 0 ? 'nut' : ''}`}
                      onClick={() => { if (p.mode === 'free') p.onCellClick(s, f); }}
                      title={`${guitarNote(s, f).name} — ${['low E', 'A', 'D', 'G', 'B', 'high E'][s]} string, fret ${f}`}
                      aria-label={`${guitarNote(s, f).name}, string ${s + 1}, fret ${f}`}
                    >
                      <span className="string-line" />
                      {f > 0 && INLAYS.has(f) && <span className="fb-inlay" />}
                      {f === 12 && <span className="fb-inlay" style={{ marginLeft: -16 }} />}
                      {f === 12 && <span className="fb-inlay" style={{ marginLeft: 16 }} />}
                      {isDot && <span className={`fb-dot ${p.strummedStrings.has(s) ? 'strummed' : ''}`} style={fromHand ? { background: '#22d3ee', borderColor: '#0e7490' } : undefined} />}
                      {isOpen && <span className="fb-open">○</span>}
                      {isMutedCell && <span className="fb-muted">✕</span>}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      <div className="btnrow" style={{ marginTop: 14, justifyContent: 'space-between' }}>
        <div className="btnrow" aria-live="polite">
          {OPEN_STRING_MIDI.map((_, s) => {
            const f = displayFret(s);
            if (f == null) return <span key={s} className="chip muted">{['E', 'A', 'D', 'G', 'B', 'e'][s]} — no finger</span>;
            if (f < 0) return <span key={s} className="chip">✕ muted</span>;
            const n = guitarNote(s, f);
            return <span key={s} className={`chip ${p.strummedStrings.has(s) ? 'playing' : ''}`}>{['E', 'A', 'D', 'G', 'B', 'e'][s]} string → <strong>{n.name}</strong>{f === 0 ? ' (open)' : ` · fret ${f}`}</span>;
          })}
        </div>
        <button className="btn primary strum-btn" onClick={p.onStrum} aria-label="Strum the selected notes">♪ Strum</button>
      </div>
      <p className="muted small" aria-live="polite">
        {p.lastStrumLabel || 'Use the selected guitar camera gesture to strum. Either hand works in Chord mode. Strings flash pink as they sound.'}
        {' '}Standard tuning E2–A2–D3–G3–B3–E4, frets 0–15 shown. In chord mode the strum always plays {p.chord.name} ({played.length} strings).
      </p>
    </div>
  );
}
