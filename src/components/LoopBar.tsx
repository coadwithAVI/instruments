import { useEffect, useRef, useState } from 'react';
import type { LoopEngine } from '../lib/loopEngine';
import type { LoopEvent } from '../lib/project';

interface Props {
  engineRef: React.RefObject<LoopEngine | null>;
  bpm: number; onBpm: (n: number) => void;
  beatsPerLoop: number; onBeats: (n: number) => void;
  quantize16: boolean; onQuantize: (v: boolean) => void;
  metronome: boolean; onMetronome: (v: boolean) => void;
  countIn: boolean; onCountIn: (v: boolean) => void;
  overdub: boolean; onOverdub: (v: boolean) => void;
  playing: boolean; capturing: boolean; countInLeft: number | null;
  onPlay: () => void; onStop: () => void; onRecordToggle: () => void; onClear: () => void;
  events: LoopEvent[];
  projectName: string; onProjectName: (s: string) => void;
  onDownloadJson: () => void; onOpenFile: (f: File) => void;
  onSaveBrowser: () => void; onLoadBrowser: () => void; hasBrowserSave: boolean;
  onExportWav: () => void; exporting: boolean;
  statusMsg: string;
}

export default function LoopBar(p: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [pos, setPos] = useState(0);
  const [curBeat, setCurBeat] = useState(0);

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const eng = p.engineRef.current;
      if (eng && eng.playing) {
        const b = eng.positionBeat() ?? 0;
        setPos(b / eng.beatsPerLoop);
        setCurBeat(Math.floor(b));
      } else { setPos(0); setCurBeat(0); }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [p.engineRef]);

  const beatDots = Array.from({ length: p.beatsPerLoop }, (_, i) => i);

  return (
    <div>
      <div className="transport" role="group" aria-label="Loop transport">
        <button className={`btn rec ${p.capturing ? 'on' : ''}`} onClick={p.onRecordToggle} aria-pressed={p.capturing}>
          {p.capturing ? <><span className="pulse">●</span> Recording…</> : '● Record'}
        </button>
        <button className="btn primary" onClick={p.onPlay} disabled={p.playing}>▶ Play loop</button>
        <button className="btn" onClick={p.onStop} disabled={!p.playing}>⏹ Stop</button>
        <button className="btn danger" onClick={p.onClear} disabled={p.events.length === 0}>🗑 Clear loop</button>
        <span className="chip" aria-live="polite">
          {p.countInLeft != null && p.countInLeft > 0
            ? <><span className="countin" style={{ fontSize: 20 }}>{p.countInLeft}</span>&nbsp;count-in… get ready!</>
            : p.capturing ? <span style={{ color: '#fb7185' }}>● capturing — play now (overdub {p.overdub ? 'on' : 'off'})</span>
            : p.playing ? '▶ Loop playing'
            : p.events.length ? `${p.events.length} note${p.events.length === 1 ? '' : 's'} in loop` : 'Empty loop — press Record, then play!'}
        </span>
        <span className="btnrow" aria-label="Beat indicator">
          {beatDots.map((i) => (
            <span key={i} className={`beat-dot ${p.playing && curBeat === i ? 'on' : ''} ${p.capturing && curBeat === i ? 'rec' : ''}`} />
          ))}
        </span>
      </div>

      <div className="loop-track" aria-hidden="true">
        <div className="loop-fill" style={{ width: `${pos * 100}%` }} />
        <div className="loop-ticks">{beatDots.map((i) => <i key={i} />)}</div>
      </div>
      <div className="tiny muted">Loop progress · {p.beatsPerLoop} beats at {p.bpm} BPM = {(p.beatsPerLoop * 60 / p.bpm).toFixed(1)} seconds per loop. {p.statusMsg}</div>

      <div className="ctl-grid">
        <div className="ctl">
          <label htmlFor="bpm">Tempo — {p.bpm} BPM</label>
          <div className="btnrow">
            <input id="bpm" type="range" min={50} max={200} step={1} value={p.bpm} onChange={(e) => p.onBpm(Number(e.target.value))} style={{ flex: 1 }} />
            <input type="number" min={30} max={300} value={p.bpm} onChange={(e) => p.onBpm(Math.max(30, Math.min(300, Number(e.target.value) || 100)))} style={{ width: 72 }} aria-label="BPM value" />
          </div>
        </div>
        <div className="ctl">
          <label htmlFor="beats">Loop length</label>
          <select id="beats" className="sel-input" value={p.beatsPerLoop} onChange={(e) => p.onBeats(Number(e.target.value))}>
            <option value={4}>4 beats (1 bar)</option>
            <option value={8}>8 beats (2 bars)</option>
            <option value={16}>16 beats (4 bars)</option>
          </select>
        </div>
        <div className="ctl">
          <label>Options</label>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label className="check"><input type="checkbox" checked={p.metronome} onChange={(e) => p.onMetronome(e.target.checked)} /> Metronome click</label>
            <label className="check"><input type="checkbox" checked={p.countIn} onChange={(e) => p.onCountIn(e.target.checked)} /> 1-bar count-in before recording</label>
            <label className="check"><input type="checkbox" checked={p.quantize16} onChange={(e) => p.onQuantize(e.target.checked)} /> Quantize to 16ths</label>
            <label className="check"><input type="checkbox" checked={p.overdub} onChange={(e) => p.onOverdub(e.target.checked)} /> Overdub while loop plays</label>
          </div>
        </div>
        <div className="ctl">
          <label htmlFor="pname">Project name</label>
          <input id="pname" type="text" value={p.projectName} onChange={(e) => p.onProjectName(e.target.value)} placeholder="My hand loop" style={{ width: '100%' }} />
        </div>
      </div>

      <h3>Save / open / export</h3>
      <div className="btnrow">
        <button className="btn sm" onClick={p.onDownloadJson} disabled={p.events.length === 0}>⬇ Download project (.json)</button>
        <button className="btn sm" onClick={() => fileRef.current?.click()}>⬆ Open project file…</button>
        <input ref={fileRef} type="file" accept=".json,application/json" className="hidden-input" aria-label="Open project JSON file"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) p.onOpenFile(f); e.target.value = ''; }} />
        <button className="btn sm" onClick={p.onSaveBrowser} disabled={p.events.length === 0}>💾 Save in this browser</button>
        <button className="btn sm" onClick={p.onLoadBrowser} disabled={!p.hasBrowserSave}>📂 Load from browser</button>
        <button className="btn sm primary" onClick={p.onExportWav} disabled={p.events.length === 0 || p.exporting}>
          {p.exporting ? 'Rendering…' : '⬇ Export audio (.wav)'}
        </button>
      </div>
      <p className="tiny muted" style={{ marginTop: 6 }}>
        Project (.json) contains every note, its beat, tempo, loop length and settings — use <em>Open project file</em> to reopen it later.
        Export renders the loop twice to a WAV audio file (44.1 kHz). Nothing is uploaded.
      </p>

      {p.events.length > 0 && (
        <>
          <h3>Notes in loop ({p.events.length})</h3>
          <div className="evt-list" aria-label="Recorded notes">
            {p.events.map((ev) => (
              <span key={ev.id} className="evt-chip">beat {ev.beat.toFixed(2)} · {ev.label ?? ev.kind}</span>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
