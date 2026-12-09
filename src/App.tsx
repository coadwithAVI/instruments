import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PianoView from './components/PianoView';
import GuitarView from './components/GuitarView';
import DrumsView from './components/DrumsView';
import CameraPanel, { type CameraFrame } from './components/CameraPanel';
import LoopBar from './components/LoopBar';
import { AudioEngine, renderDrum, renderGuitarNote, renderPianoNote, renderStrum } from './lib/audioEngine';
import { LoopEngine } from './lib/loopEngine';
import { DownwardStrikeDetector, PianoPressDetector, FINGERTIP_INDICES, FINGER_NAMES, insidePlayArea, isFingerExtended, minStrikeVelocity, pressLineFor, palmCenter, strumVelocity, toPlayArea, type Pt } from './lib/gestures';
import { mapPianoPoint, shiftRangeByOctaves, PIANO_VIEW_PRESETS } from './lib/pianoKeyMap';
import { CHORDS, chordMidis, guitarNote, mapGuitarPoint, type ChordDef } from './lib/guitarData';
import { drumZoneAt, zoneById, type DrumPadId } from './lib/drumMap';
import { midiToNoteName } from './lib/music';
import { encodeWav } from './lib/wav';
import {
  serializeProject, parseProject, saveProjectToBrowser, loadProjectFromBrowser, BROWSER_STORAGE_KEY,
  type InstrumentId, type LoopEvent, type ProjectData,
} from './lib/project';
import { PinchPlayer, pinchRatio } from './lib/cameraControls';
import type { TrackedHand } from './lib/handTracking';

interface FingerTarget {
  id: string;
  u: number; v: number;
  label: string;
  midi?: number | null;
  pad?: DrumPadId | null;
  ambiguous: boolean;
  extended: boolean;
  kind: 'camera' | 'pointer';
}

const CAL_LABELS: Record<InstrumentId, string> = {
  piano: '🎹 Piano area · left→right = low→high keys · tap DOWN to play',
  guitar: '🎸 Guitar area · left = frets · right side = strum zone',
  drums: '🥁 Drums area · strike DOWN into a drum zone',
};

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
function safeFileName(name: string) {
  return (name.trim().replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '') || 'hand-loop');
}

export default function App() {
  // ---------- audio ----------
  const audioRef = useRef<AudioEngine | null>(null);
  if (!audioRef.current) audioRef.current = new AudioEngine();
  const [audioReady, setAudioReady] = useState(false);
  const [audioError, setAudioError] = useState('');
  const [volume, setVolume] = useState(0.8);

  const ensureAudio = useCallback((): boolean => {
    try {
      audioRef.current!.ensure();
      setAudioReady(true);
      setAudioError('');
      return true;
    } catch (e) {
      setAudioError(e instanceof Error ? e.message : 'Audio is unavailable in this browser.');
      return false;
    }
  }, []);

  // ---------- instrument + camera settings ----------
  const [instrument, setInstrument] = useState<InstrumentId>('piano');
  const [cameraGesture, setCameraGesture] = useState<'pinch' | 'motion'>('pinch');
  const cameraGestureRef = useRef(cameraGesture); cameraGestureRef.current = cameraGesture;
  const pinchPlayerRef = useRef(new PinchPlayer());
  const [cameraFeedback, setCameraFeedback] = useState('Start camera, then open thumb + index to prepare.');
  const [sensitivity, setSensitivity] = useState(5);
  const [playArea, setPlayArea] = useState({ x: 0.08, y: 0.1, w: 0.84, h: 0.8 });
  const playAreaRef = useRef(playArea); playAreaRef.current = playArea;
  const sensRef = useRef(sensitivity); sensRef.current = sensitivity;
  const instrumentRef = useRef(instrument); instrumentRef.current = instrument;

  // piano range
  const [presetId, setPresetId] = useState('full88');
  const [rangeStart, setRangeStart] = useState(21);
  const [rangeEnd, setRangeEnd] = useState(108);
  const rangeRef = useRef<[number, number]>([48, 83]); rangeRef.current = [rangeStart, rangeEnd];

  // guitar
  const [gMode, setGMode] = useState<'chord' | 'free'>('chord');
  const [chordId, setChordId] = useState('Em');
  const chord: ChordDef = useMemo(() => CHORDS.find((c) => c.id === chordId) ?? CHORDS[0], [chordId]);
  const chordRef = useRef(chord); chordRef.current = chord;
  const gModeRef = useRef(gMode); gModeRef.current = gMode;
  const [manualFrets, setManualFrets] = useState<(number | undefined)[]>(Array(6).fill(undefined));
  const manualFretsRef = useRef(manualFrets); manualFretsRef.current = manualFrets;
  const [handFrets, setHandFrets] = useState<(number | undefined)[]>(Array(6).fill(undefined));
  const handFretsRef = useRef(handFrets); handFretsRef.current = handFrets;
  const [rightHanded, setRightHanded] = useState(true);
  const rightHandedRef = useRef(rightHanded); rightHandedRef.current = rightHanded;
  const [strummedStrings, setStrummedStrings] = useState<Set<number>>(new Set());
  const [lastStrumLabel, setLastStrumLabel] = useState('');

  // highlights / feedback
  const [activeMidis, setActiveMidis] = useState<Set<number>>(new Set());
  const [activePads, setActivePads] = useState<Set<string>>(new Set());
  const [lastNote, setLastNote] = useState('');
  const [lastNoteKey, setLastNoteKey] = useState(0);
  const flashTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const flash = useCallback((key: string, ms: number, fn: () => void) => {
    const old = flashTimers.current.get(key);
    if (old) clearTimeout(old);
    flashTimers.current.set(key, setTimeout(() => { fn(); flashTimers.current.delete(key); }, ms));
  }, []);

  const sayNote = useCallback((text: string) => { setLastNote(text); setLastNoteKey((k) => k + 1); }, []);

  // finger targets for visual feedback
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [pianoHands, setPianoHands] = useState<Pt[][]>([]);
  const [handTargets, setHandTargets] = useState<FingerTarget[]>([]);
  const [pointerTarget, setPointerTarget] = useState<FingerTarget | null>(null);
  const fingerTargets = useMemo(() => [...handTargets, ...(pointerTarget ? [pointerTarget] : [])], [handTargets, pointerTarget]);

  // ---------- loop studio state ----------
  const [bpm, setBpm] = useState(100);
  const [beatsPerLoop, setBeatsPerLoop] = useState(4);
  const [quantize16, setQuantize16] = useState(true);
  const [metronome, setMetronome] = useState(true);
  const [countIn, setCountIn] = useState(true);
  const [overdub, setOverdub] = useState(true);
  const [playingUi, setPlayingUi] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [countInLeft, setCountInLeft] = useState<number | null>(null);
  const [loopEvents, setLoopEvents] = useState<LoopEvent[]>([]);
  const [projectName, setProjectName] = useState('My hand loop');
  const [statusMsg, setStatusMsg] = useState('');
  const [exporting, setExporting] = useState(false);
  const [hasBrowserSave, setHasBrowserSave] = useState(false);
  const [showZones, setShowZones] = useState(true);

  const engineRef = useRef<LoopEngine | null>(null);
  const bpmRef = useRef(bpm); bpmRef.current = bpm;
  const beatsRef = useRef(beatsPerLoop); beatsRef.current = beatsPerLoop;
  const quantRef = useRef(quantize16); quantRef.current = quantize16;
  const metroRef = useRef(metronome); metroRef.current = metronome;
  const countInRef = useRef(countIn); countInRef.current = countIn;
  const overdubRef = useRef(overdub); overdubRef.current = overdub;

  const syncLoopEvents = useCallback(() => {
    const eng = engineRef.current;
    if (eng) setLoopEvents([...eng.events]);
  }, []);

  const flashPiano = useCallback((midi: number) => {
    setActiveMidis((prev) => { const n = new Set(prev); n.add(midi); return n; });
    flash(`p${midi}`, 550, () => setActiveMidis((prev) => { const n = new Set(prev); n.delete(midi); return n; }));
  }, [flash]);
  const flashPad = useCallback((pad: string) => {
    setActivePads((prev) => { const n = new Set(prev); n.add(pad); return n; });
    flash(`d${pad}`, 380, () => setActivePads((prev) => { const n = new Set(prev); n.delete(pad); return n; }));
  }, [flash]);
  const flashStrings = useCallback((strings: number[]) => {
    setStrummedStrings(new Set(strings));
    flash('strum', 600, () => setStrummedStrings(new Set()));
  }, [flash]);

  const playEventSound = useCallback((ev: LoopEvent, when?: number) => {
    const audio = audioRef.current!;
    if (ev.kind === 'piano' && ev.midi != null) audio.playPiano(ev.midi, ev.velocity, when);
    else if (ev.kind === 'guitar-note' && ev.midi != null) audio.playGuitar(ev.midi, ev.velocity, when);
    else if (ev.kind === 'guitar-strum' && ev.midis) audio.playStrum(ev.midis, ev.velocity, when);
    else if (ev.kind === 'drum' && ev.pad) audio.playDrum(ev.pad, ev.velocity, when);
  }, []);

  const highlightEvent = useCallback((ev: LoopEvent) => {
    if (ev.kind === 'piano' && ev.midi != null) { flashPiano(ev.midi); sayNote(`${ev.label ?? midiToNoteName(ev.midi)} · piano (loop)`); }
    else if (ev.kind === 'drum' && ev.pad) { flashPad(ev.pad); sayNote(`${zoneById(ev.pad as DrumPadId).label} · drums (loop)`); }
    else if (ev.kind === 'guitar-strum') { sayNote(`${ev.label ?? 'Strum'} · guitar (loop)`); setLastStrumLabel(ev.label ?? ''); }
  }, [flashPiano, flashPad, sayNote]);

  // create loop engine once
  useEffect(() => {
    if (engineRef.current) return;
    const audio = audioRef.current!;
    const eng = new LoopEngine({
      getCtxTime: () => (audio.ctx ? audio.ctx.currentTime : performance.now() / 1000),
      onFireEvent: () => undefined,
      onMetronome: (_beat, accent, when) => { if (audio.ctx) audio.playClick(accent, when); },
      onCountInBeat: (left) => setCountInLeft(left),
    });
    eng.onFireEventAt = (ev, when) => {
      playEventSound(ev, when);
      const delay = Math.max(0, (when - audio.now) * 1000);
      setTimeout(() => highlightEvent(ev), delay);
    };
    engineRef.current = eng;
    try { setHasBrowserSave(!!localStorage.getItem(BROWSER_STORAGE_KEY)); } catch { /* ignore */ }
    // poll transport flags (count-in -> recording flip, etc.)
    const iv = setInterval(() => {
      const e = engineRef.current; if (!e) return;
      setPlayingUi((prev) => (prev === e.playing ? prev : e.playing));
      setCapturing((prev) => (prev === e.recording ? prev : e.recording));
      if (e.recording) setCountInLeft((prev) => (prev === null ? prev : null));
      if (!e.playing) setCountInLeft((prev) => (prev === null ? prev : null));
    }, 150);
    return () => { clearInterval(iv); eng.stop(); engineRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyEngineSettings = useCallback(() => {
    const eng = engineRef.current; if (!eng) return;
    eng.bpm = bpmRef.current;
    eng.beatsPerLoop = beatsRef.current;
    eng.quantize16 = quantRef.current;
    eng.metronome = metroRef.current;
    eng.countInBars = countInRef.current ? 1 : 0;
  }, []);

  useEffect(() => { audioRef.current!.setVolume(volume); }, [volume]);

  // ---------- live note triggers (recorded when capturing) ----------
  const recordIfCapturing = useCallback((ev: Omit<LoopEvent, 'id' | 'beat'>) => {
    const eng = engineRef.current; if (!eng) return;
    const stored = eng.recordEvent(ev);
    if (stored) { syncLoopEvents(); setStatusMsg(`Recorded ${stored.label ?? stored.kind} at beat ${stored.beat.toFixed(2)}.`); }
  }, [syncLoopEvents]);

  const playLivePiano = useCallback((midi: number, velocity = 0.85) => {
    if (!ensureAudio()) return;
    audioRef.current!.playPiano(midi, velocity);
    flashPiano(midi);
    sayNote(`${midiToNoteName(midi)} · piano`);
    recordIfCapturing({ kind: 'piano', instrument: 'piano', midi, velocity, label: midiToNoteName(midi) });
  }, [ensureAudio, flashPiano, sayNote, recordIfCapturing]);

  const playLiveDrum = useCallback((pad: DrumPadId, velocity = 0.9) => {
    if (!ensureAudio()) return;
    audioRef.current!.playDrum(pad, velocity);
    flashPad(pad);
    sayNote(`${zoneById(pad).label} · drums`);
    recordIfCapturing({ kind: 'drum', instrument: 'drums', pad, velocity, label: zoneById(pad).label });
  }, [ensureAudio, flashPad, sayNote, recordIfCapturing]);

  const currentStrumNotes = useCallback((): { midis: number[]; strings: number[]; label: string } => {
    if (gModeRef.current === 'chord') {
      const c = chordRef.current;
      const strings = c.frets.map((f, i) => (f >= 0 ? i : -1)).filter((i) => i >= 0);
      return { midis: chordMidis(c), strings, label: `${c.name} chord` };
    }
    const frets: number[] = [];
    const strings: number[] = [];
    const names: string[] = [];
    for (let s = 0; s < 6; s++) {
      const f = handFretsRef.current[s] ?? manualFretsRef.current[s];
      if (f != null && f >= 0) { strings.push(s); frets.push(f); names.push(guitarNote(s, f).name); }
    }
    if (strings.length === 0) {
      return { midis: [40, 45, 50, 55, 59, 64], strings: [0, 1, 2, 3, 4, 5], label: 'Open strings (E2–E4)' };
    }
    return { midis: strings.map((s, i) => guitarNote(s, frets[i]).midi), strings, label: names.join(' · ') };
  }, []);

  const doStrum = useCallback((source: string) => {
    const { midis, strings, label } = currentStrumNotes();
    if (!midis.length) { setStatusMsg('No strings selected to strum.'); return; }
    if (!ensureAudio()) return;
    audioRef.current!.playStrum(midis, 0.88);
    flashStrings(strings);
    setLastStrumLabel(`♪ ${label} — via ${source}`);
    sayNote(`${label} · guitar strum`);
    recordIfCapturing({ kind: 'guitar-strum', instrument: 'guitar', midis: [...midis], velocity: 0.88, label });
  }, [currentStrumNotes, ensureAudio, flashStrings, sayNote, recordIfCapturing]);

  // ---------- gesture detectors ----------
  const pianoDetectorRef = useRef<PianoPressDetector | null>(null);
  if (!pianoDetectorRef.current) pianoDetectorRef.current = new PianoPressDetector();
  const drumDetectorRef = useRef<DownwardStrikeDetector | null>(null);
  if (!drumDetectorRef.current) drumDetectorRef.current = new DownwardStrikeDetector();
  const strumDetectorRef = useRef<DownwardStrikeDetector | null>(null);
  if (!strumDetectorRef.current) strumDetectorRef.current = new DownwardStrikeDetector(320);
  const seenFingersRef = useRef<Set<string>>(new Set());
  const handFretsJsonRef = useRef('');
  const guitarRolesRef = useRef<{fret?: string; strum?: string}>({});

  useEffect(() => {
    guitarRolesRef.current = {};
    pinchPlayerRef.current.clear();
    pianoDetectorRef.current?.clear(); drumDetectorRef.current?.clear(); strumDetectorRef.current?.clear();
    setHandTargets([]);
  }, [instrument, cameraGesture, presetId, rangeStart, rangeEnd, playArea, gMode, rightHanded, chordId]);

  const handleHands = useCallback((hands: TrackedHand[], now: number) => {
    hands = hands.filter(h => h.score >= .7);
    const inst = instrumentRef.current;
    const area = playAreaRef.current;
    const level = sensRef.current;
    const pinchMode = cameraGestureRef.current === 'pinch';
    const feedback: string[] = [];
    const pinchIds = new Set<string>();
    let strumReady = false;
    setPianoHands(hands.map(h => h.landmarks.map(p => toPlayArea(p, area))));
    const targets: FingerTarget[] = [];
    const seen = new Set<string>();

    // choose fretting / strumming hands
    let fretIdx = hands.findIndex((h) => h.handedness === (rightHandedRef.current ? 'Left' : 'Right'));
    if (fretIdx < 0 && hands.length > 0) {
      if (hands.length === 1) fretIdx = 0;
      else {
        const order = hands.map((h, i) => ({ i, x: h.landmarks[0]?.x ?? 0.5 })).sort((a, b) => (rightHandedRef.current ? b.x - a.x : a.x - b.x));
        fretIdx = order[0].i;
      }
    }
    let strumIdx = hands.findIndex((h, i) => i !== fretIdx && h.handedness === (rightHandedRef.current ? 'Right' : 'Left'));
    if (strumIdx < 0) strumIdx = hands.findIndex((_, i) => i !== fretIdx);
    const roles = guitarRolesRef.current;
    const oldFret = hands.findIndex(h => h.id != null && h.id === roles.fret);
    const oldStrum = hands.findIndex(h => h.id != null && h.id === roles.strum);
    if (oldFret >= 0) fretIdx = oldFret;
    else if (oldStrum >= 0) fretIdx = hands.findIndex((_, i) => i !== oldStrum);
    strumIdx = oldStrum >= 0 ? oldStrum : hands.findIndex((_, i) => i !== fretIdx);
    guitarRolesRef.current = {fret: hands[fretIdx]?.id, strum: hands[strumIdx]?.id};
    // Chord mode needs no fretting hand: either visible hand can strum.
    if (gModeRef.current === 'chord') strumIdx = -1;

    const newHandFrets: (number | undefined)[] = Array(6).fill(undefined);

    hands.forEach((hand, hi) => {
      if (hand.score < 0.7) return;
      const handId = hand.id ?? `h${hi}`;
      const lm = hand.landmarks;
      if (pinchMode) {
        pinchIds.add(handId);
        const pt = toPlayArea(lm[8], area);
        let target: string | null = null;
        if (insidePlayArea(pt)) {
          if (inst === 'piano') {
            const [rs, re] = rangeRef.current;
            const m = mapPianoPoint(pt.x, Math.min(pt.y, pressLineFor(level)), rs, re);
            if (m.midi != null && !m.ambiguous) target = String(m.midi);
            targets.push({id: handId, u: pt.x, v: pt.y, midi: m.midi, label: m.midi != null ? midiToNoteName(m.midi) : 'Between keys', ambiguous: m.ambiguous, extended: true, kind: 'camera'});
          } else if (inst === 'drums') {
            const z = drumZoneAt(pt.x, pt.y);
            target = z.pad;
            targets.push({id: handId, u: pt.x, v: pt.y, pad: z.pad, label: z.pad ? zoneById(z.pad).label : 'Aim inside a drum', ambiguous: z.ambiguous, extended: true, kind: 'camera'});
          } else if (gModeRef.current === 'chord' || hi === strumIdx) {
            target = 'strum';
            targets.push({id: handId, u: pt.x, v: pt.y, label: 'Pinch to strum', ambiguous: false, extended: true, kind: 'camera'});
          }
        }
        const result = pinchPlayerRef.current.feed(handId, target, pinchRatio(hand.rawLandmarks ?? lm), now, level, pt);
        feedback.push(`${hand.handedness} hand: ${result.hint}`);
        if (result.fired) {
          if (inst === 'piano') playLivePiano(Number(result.fired), .85);
          else if (inst === 'drums') playLiveDrum(result.fired as DrumPadId, .9);
          else strumReady = true;
        }
        if (inst !== 'guitar') return;
      }
      const extendedCount = FINGERTIP_INDICES.filter((tip) => isFingerExtended(lm, tip)).length;
      const isFist = extendedCount <= 1;

      FINGERTIP_INDICES.forEach((tip, fi) => {
        const raw = lm[tip];
        if (!raw) return;
        const fingerId = `${handId}-${FINGER_NAMES[fi]}`;
        const playPt = toPlayArea(raw, area);
        const extended = isFingerExtended(lm, tip);
        if (!insidePlayArea(playPt)) return;
        seen.add(fingerId);

        if (inst === 'piano' && !pinchMode) {
          const [rs, re] = rangeRef.current;
          const m = mapPianoPoint(playPt.x, Math.min(playPt.y, pressLineFor(level)), rs, re);
          targets.push({ id: fingerId, u: playPt.x, v: playPt.y, label: m.midi != null ? midiToNoteName(m.midi) : '?', midi: m.midi, ambiguous: m.ambiguous || !extended, extended, kind: 'camera' });
          if (extended) {
            const ev = pianoDetectorRef.current!.feed(fingerId, playPt, now, level, false);
            if (ev && m.midi != null && !m.ambiguous) {
              playLivePiano(m.midi, Math.max(0.55, Math.min(0.97, 0.55 + ev.velocity * 0.08)));
            }
          }
        } else if (inst === 'drums' && !pinchMode) {
          const zone = drumZoneAt(playPt.x, playPt.y);
          targets.push({ id: fingerId, u: playPt.x, v: playPt.y, label: zone.pad ? zoneById(zone.pad).label : '…', pad: zone.pad, ambiguous: zone.ambiguous, extended, kind: 'camera' });
          if (extended && tip === 8 && !isFist) {
            const ev = drumDetectorRef.current!.feed(fingerId, playPt, now, minStrikeVelocity(level), false);
            if (ev && zone.pad) playLiveDrum(zone.pad, Math.max(0.6, Math.min(1, 0.6 + ev.velocity * 0.1)));
          }
        } else if (inst === 'guitar') {
          if (gModeRef.current === 'free' && hi === fretIdx && extended) {
            const g = mapGuitarPoint(playPt.x, playPt.y);
            targets.push({ id: fingerId, u: playPt.x, v: playPt.y, label: g.name, midi: g.midi, ambiguous: g.ambiguous, extended, kind: 'camera' });
            if (!g.ambiguous) newHandFrets[g.stringIndex] = g.fret;
          }
        }
      });

      if (!pinchMode && inst === 'drums' && isFist) {
        // Fist pump = kick-friendly striker (also works for any low zone).
        const palmPlay = toPlayArea(palmCenter(lm), area);
        if (insidePlayArea(palmPlay)) {
          const fid = `${handId}-palm`;
          seen.add(fid);
          const ev = drumDetectorRef.current!.feed(fid, palmPlay, now, minStrikeVelocity(level), false);
          if (ev) {
            const zone = drumZoneAt(palmPlay.x, palmPlay.y);
            if (zone.pad) playLiveDrum(zone.pad, 0.9);
            // Outside a clear zone, remain silent rather than guessing.
          }
        }
      }

      if (!pinchMode && inst === 'guitar' && (gModeRef.current === 'chord' || hi === strumIdx)) {
        const palmPlay = toPlayArea(palmCenter(lm), area);
        targets.push({ id: `${handId}-palm`, u: palmPlay.x, v: palmPlay.y, label: 'strum hand ↓', ambiguous: false, extended: true, kind: 'camera' });
        const sid = `${handId}-strum`;
        seen.add(sid);
        if (insidePlayArea(palmPlay)) {
          const ev = strumDetectorRef.current!.feed(`${handId}-strum`, palmPlay, now, strumVelocity(level), false);
          if (ev) strumReady = true;
        }
      }
    });

    // release detectors for fingers that left the area / hands that vanished
    for (const id of Array.from(seenFingersRef.current)) {
      if (!seen.has(id)) { pianoDetectorRef.current!.release(id); drumDetectorRef.current!.release(id); strumDetectorRef.current!.release(id); }
    }
    pinchPlayerRef.current.retain(pinchIds);
    setCameraFeedback(hands.length ? (pinchMode ? feedback.join(' · ') : `${hands.length} hand(s) ready: aim, raise, then move down deliberately`) : 'No confident hands: show both whole hands, separated, in good light.');
    seenFingersRef.current = seen;
    setHandTargets(targets);

    if (inst === 'guitar') {
      const json = JSON.stringify(newHandFrets);
      if (json !== handFretsJsonRef.current) {
        handFretsJsonRef.current = json;
        handFretsRef.current = newHandFrets;
        setHandFrets(newHandFrets);
      }
    }
    if (strumReady) doStrum(pinchMode ? 'camera pinch' : 'camera swipe');
  }, [playLivePiano, playLiveDrum, doStrum]);

  const handlePointer = useCallback((pointer: { pt: Pt; down: boolean } | null, now: number) => {
    const inst = instrumentRef.current;
    const area = playAreaRef.current;
    const level = sensRef.current;
    if (!pointer) { setPointerTarget(null); return; }
    const playPt = toPlayArea(pointer.pt, area);
    if (!insidePlayArea(playPt)) { setPointerTarget(null); return; }

    if (inst === 'piano') {
      const [rs, re] = rangeRef.current;
      const m = mapPianoPoint(playPt.x, playPt.y, rs, re);
      setPointerTarget({ id: 'pointer', u: playPt.x, v: playPt.y, label: m.midi != null ? midiToNoteName(m.midi) : '?', midi: m.midi, ambiguous: m.ambiguous, extended: true, kind: 'pointer' });
      const ev = pianoDetectorRef.current!.feed('pointer', playPt, now, level, pointer.down, pointer.down);
      if (ev && m.midi != null && !m.ambiguous) playLivePiano(m.midi, 0.85);
    } else if (inst === 'drums') {
      const zone = drumZoneAt(playPt.x, playPt.y);
      setPointerTarget({ id: 'pointer', u: playPt.x, v: playPt.y, label: zone.pad ? zoneById(zone.pad).label : '…', pad: zone.pad, ambiguous: zone.ambiguous, extended: true, kind: 'pointer' });
      const ev = drumDetectorRef.current!.feed('pointer', playPt, now, minStrikeVelocity(level), pointer.down, pointer.down);
      if (ev && zone.pad) playLiveDrum(zone.pad, 0.9);
    } else {
      // guitar: left side = fret with pointer, right side + held & swept down = strum
      const g = mapGuitarPoint(playPt.x, playPt.y);
      setPointerTarget({ id: 'pointer', u: playPt.x, v: playPt.y, label: playPt.x > 0.45 ? 'strum ↓' : g.name, midi: g.midi, ambiguous: g.ambiguous, extended: true, kind: 'pointer' });
      if (playPt.x <= 0.45 && !g.ambiguous) {
        setManualFrets((prev) => {
          if (prev[g.stringIndex] === g.fret) return prev;
          const n = [...prev]; n[g.stringIndex] = g.fret; return n;
        });
      }
      if (playPt.x > 0.45 && pointer.down) {
        const ev = strumDetectorRef.current!.feed('pointerStrum', playPt, now, strumVelocity(level), false);
        if (ev) doStrum('mouse swipe in camera area');
      }
    }
  }, [playLivePiano, playLiveDrum, doStrum]);

  const handleFrame = useCallback((f: CameraFrame) => {
    if (f.hands) handleHands(f.hands, f.now);
    if (f.pointer !== undefined) handlePointer(f.pointer, f.now);
  }, [handleHands, handlePointer]);

  // derived visual targets
  const pianoTarget = fingerTargets.find((t) => t.midi != null && !t.ambiguous && t.extended);
  const pianoAmbiguous = fingerTargets.find((t) => t.midi != null && t.ambiguous);
  const drumTarget = fingerTargets.find((t) => t.pad)?.pad ?? null;

  const onPreset = (id: string) => {
    setPresetId(id);
    const p = PIANO_VIEW_PRESETS[id];
    if (p) { setRangeStart(p.start); setRangeEnd(p.end); }
  };
  const onShift = (oct: number) => {
    const [s, e] = shiftRangeByOctaves(rangeStart, rangeEnd, oct);
    setRangeStart(s); setRangeEnd(e); setPresetId('custom');
  };

  // ---------- transport ----------
  const onPlay = () => {
    if (!ensureAudio()) return;
    applyEngineSettings();
    setCapturing(false);
    engineRef.current?.start(false);
    setPlayingUi(true);
    setStatusMsg('Loop playing. Press ● Record (with Overdub on) to add notes live.');
  };
  const onStop = () => {
    engineRef.current?.stop();
    setPlayingUi(false); setCapturing(false); setCountInLeft(null);
    setStatusMsg('Stopped. Your recorded notes are kept — press Play to hear the loop again.');
  };
  const onRecordToggle = () => {
    if (!ensureAudio()) return;
    applyEngineSettings();
    const eng = engineRef.current; if (!eng) return;
    if (!eng.playing) {
      setCapturing(true);
      eng.setRecordingCapture(true);
      setPlayingUi(true);
      setStatusMsg(countInRef.current ? 'Count-in playing… then record your performance!' : 'Recording… play your instrument now!');
    } else if (eng.recording) {
      setCapturing(false);
      eng.setRecordingCapture(false);
      setStatusMsg('Recording paused — loop keeps playing. Press Record again to overdub more notes.');
    } else {
      if (!overdubRef.current) { setStatusMsg('⚠ Overdub is off — tick “Overdub while loop plays” first, then Record adds notes without restarting.'); return; }
      setCapturing(true);
      eng.setRecordingCapture(true);
      setStatusMsg('Overdubbing — new notes join the loop!');
    }
  };
  const onClear = () => {
    engineRef.current?.clearEvents();
    setLoopEvents([]);
    setStatusMsg('Loop cleared.');
  };
  const onBpm = (v: number) => {
    setBpm(v);
    const eng = engineRef.current;
    if (eng && eng.playing) {
      const wasRec = eng.wantsRecording;
      eng.stop(); eng.bpm = v; eng.beatsPerLoop = beatsPerLoop; eng.quantize16 = quantize16; eng.metronome = metronome; eng.countInBars = countIn ? 1 : 0;
      eng.wantsRecording = wasRec;
      eng.start(false);
      eng.recording = wasRec;
      setStatusMsg(`Tempo changed to ${v} BPM — loop restarted cleanly at the new tempo.`);
    }
  };
  const onBeats = (v: number) => {
    setBeatsPerLoop(v);
    const eng = engineRef.current; if (!eng) return;
    const before = eng.events.length;
    eng.events = eng.events.filter((e) => e.beat < v);
    if (eng.events.length !== before) setStatusMsg(`Loop shortened to ${v} beats — notes past the new end were removed.`);
    syncLoopEvents();
    if (eng.playing) { onStop(); if (eng.events.length !== before) setStatusMsg(`Loop shortened to ${v} beats — notes past the new end were removed. Press ▶ Play to hear it.`); }
  };
  const onOverdub = (v: boolean) => {
    setOverdub(v);
    const eng = engineRef.current;
    if (!v && eng?.playing && eng.recording) {
      eng.setRecordingCapture(false); setCapturing(false);
      setStatusMsg('Overdub off — live playing will not be recorded.');
    }
  };

  // ---------- project save / load / export ----------
  const currentProject = useCallback((): ProjectData => ({
    app: 'hand-instruments', version: 1,
    name: projectName.trim() || 'Untitled loop',
    bpm, beatsPerLoop, quantize16, metronome,
    instrument, volume, sensitivity,
    events: engineRef.current?.events ?? loopEvents,
  }), [projectName, bpm, beatsPerLoop, quantize16, metronome, instrument, volume, sensitivity, loopEvents]);

  const applyProject = useCallback((pdata: ProjectData, source: string) => {
    const eng = engineRef.current;
    eng?.stop();
    setPlayingUi(false); setCapturing(false); setCountInLeft(null);
    setProjectName(pdata.name);
    setBpm(pdata.bpm); setBeatsPerLoop(pdata.beatsPerLoop);
    setQuantize16(pdata.quantize16); setMetronome(pdata.metronome);
    setVolume(pdata.volume); setSensitivity(pdata.sensitivity);
    setInstrument(pdata.instrument);
    if (eng) { eng.events = [...pdata.events]; eng.bpm = pdata.bpm; eng.beatsPerLoop = pdata.beatsPerLoop; eng.quantize16 = pdata.quantize16; eng.metronome = pdata.metronome; }
    setLoopEvents([...pdata.events]);
    setStatusMsg(`Opened “${pdata.name}” (${source}): ${pdata.events.length} notes at ${pdata.bpm} BPM. Press ▶ Play loop to hear it.`);
  }, []);

  const onDownloadJson = () => {
    const pdata = currentProject();
    downloadBlob(new Blob([serializeProject(pdata)], { type: 'application/json' }), `${safeFileName(pdata.name)}.json`);
    setStatusMsg(`Downloaded ${safeFileName(pdata.name)}.json — reopen it anytime with “Open project file”.`);
  };
  const onOpenFile = async (file: File) => {
    try {
      const text = await file.text();
      applyProject(parseProject(text), file.name);
    } catch (e) {
      setStatusMsg(`⚠ Could not open that file: ${e instanceof Error ? e.message : 'invalid project file'}`);
    }
  };
  const onSaveBrowser = () => {
    try {
      saveProjectToBrowser(currentProject());
      setHasBrowserSave(true);
      setStatusMsg('Saved in this browser (local storage). Use “Load from browser” to reopen it in a later visit on this device.');
    } catch { setStatusMsg('⚠ Browser storage is unavailable (private mode?). Download the .json file instead.'); }
  };
  const onLoadBrowser = () => {
    try {
      const pdata = loadProjectFromBrowser();
      if (!pdata) { setStatusMsg('No saved project found in this browser yet.'); return; }
      applyProject(pdata, 'browser save');
    } catch (e) { setStatusMsg(`⚠ Saved project is corrupt: ${e instanceof Error ? e.message : 'unknown error'}`); }
  };

  const onExportWav = async () => {
    const eng = engineRef.current;
    if (!eng || eng.events.length === 0) return;
    applyEngineSettings();
    setExporting(true);
    try {
      const sr = 44100;
      const totalSec = eng.loopSec * 2 + 1.2;
      const off = new OfflineAudioContext(2, Math.ceil(sr * totalSec), sr);
      const master = off.createGain(); master.gain.value = 0.9; master.connect(off.destination);
      for (let rep = 0; rep < 2; rep++) {
        for (const ev of eng.events) {
          const when = rep * eng.loopSec + ev.beat * eng.secPerBeat;
          if (ev.kind === 'piano' && ev.midi != null) renderPianoNote(off, master, ev.midi, when, ev.velocity);
          else if (ev.kind === 'guitar-note' && ev.midi != null) renderGuitarNote(off, master, ev.midi, when, ev.velocity);
          else if (ev.kind === 'guitar-strum' && ev.midis) renderStrum(off, master, ev.midis, when, ev.velocity);
          else if (ev.kind === 'drum' && ev.pad) renderDrum(off, master, ev.pad, when, ev.velocity);
        }
      }
      const rendered = await off.startRendering();
      const wav = encodeWav([rendered.getChannelData(0), rendered.getChannelData(1)], sr);
      const name = safeFileName(projectName);
      downloadBlob(new Blob([wav], { type: 'audio/wav' }), `${name}.wav`);
      setStatusMsg(`Exported ${name}.wav — your loop rendered twice (2 × ${eng.loopSec.toFixed(1)}s) as 44.1 kHz WAV audio.`);
    } catch (e) {
      setStatusMsg(`⚠ WAV export failed: ${e instanceof Error ? e.message : 'audio rendering unavailable'}`);
    } finally { setExporting(false); }
  };

  const instructions: Record<InstrumentId, React.ReactNode> = {
    piano: (
      <ol>
        <li><strong>Start camera</strong> (or use the mouse in the preview). Drag the orange corners so the box covers your playing area.</li>
        <li>Point a fingertip at a key — a <strong>cyan outline</strong> shows the exact key you’re targeting and its name appears in the preview targets.</li>
        <li>{cameraGesture === 'pinch' ? <><strong>Aim your index, hold briefly, then pinch thumb + index.</strong> Open fully to repeat. Both hands can play one note each together.</> : <><strong>Tap down</strong> past the dashed line. Raise above the line before the next tap. Multiple fingers can form chords.</>} Hovering never plays.</li>
        <li>Too many accidents? Lower <em>Gesture sensitivity</em>. Between keys? The app waits (shows “between keys”) instead of guessing.</li>
        <li>No camera? Click/drag keys directly, or press &amp; hold in the camera preview.</li>
      </ol>
    ),
    guitar: (
      <ol>
        <li><strong>Chord mode (recommended):</strong> pick a chord. In Beginner mode, open thumb + index, hold inside the playing area briefly, then pinch either hand to strum. In Advanced mode, swipe either hand downward inside the box. Or press <strong>♪ Strum</strong>.</li>
        <li><strong>Free fretting:</strong> your fretting hand’s fingertips (index–pinky) held on the left side set each string’s fret — dots appear on the fretboard. Then strum.</li>
        <li>Left-handed? Untick “Right-handed” so the hands swap roles.</li>
        <li>Strummed strings flash pink and their note names are listed. Mouse fallback: click fret cells to set notes, then Strum.</li>
      </ol>
    ),
    drums: (
      <ol>
        <li>{cameraGesture === 'pinch' ? <>Aim your index inside a drum zone, hold briefly, then <strong>pinch thumb + index</strong>. Open to repeat. Each hand can play a different drum.</> : <>Strike your index <strong>down fast</strong> into a zone. Lift to repeat.</>}</li>
        <li><strong>Kick without a pedal:</strong> strike the big purple Kick zone at the bottom, or pump a closed fist downward low in the box.</li>
        <li>Tick “Show camera strike zones” to see exactly where each drum lives inside your calibration area.</li>
        <li>Cyan outline = drum under your hand right now. Mouse/touch: tap drums directly or click-strike in the preview.</li>
      </ol>
    ),
  };

  return (
    <div className="wrap" onPointerDown={() => { if (!audioReady) ensureAudio(); }}>
      <header className="hero">
        <div>
          <h1>🙌 Hands-On <span className="grad">Instruments</span></h1>
          <p className="sub">Play <strong>piano</strong>, <strong>guitar</strong> and <strong>drums</strong> with your hands in front of a webcam — no instrument, no touching, no mouse required. Every note needs a deliberate tap, press or strike, so hovering never plays anything by accident.</p>
          <div className="badges">
            <span className="badge">🔒 <strong>Private:</strong> video never leaves your browser</span>
            <span className="badge">🎵 Synthesised sounds — no sample downloads</span>
            <span className="badge">🖱️ Mouse/touch fallback included</span>
          </div>
        </div>
        <div className="card" style={{ minWidth: 230 }}>
          {!audioReady ? (
            <button className="btn primary" onClick={ensureAudio}>🔊 Enable sound</button>
          ) : <span className="chip playing">🔊 Sound on</span>}
          <div style={{ marginTop: 10 }}>
            <label htmlFor="vol" className="small muted">Volume {Math.round(volume * 100)}%</label>
            <input id="vol" type="range" min={0} max={1} step={0.05} value={volume} onChange={(e) => setVolume(Number(e.target.value))} style={{ width: '100%' }} />
          </div>
          <div className="last-note" aria-live="polite">
            {lastNote ? <span key={lastNoteKey} className="flash">♪ {lastNote}</span> : <span className="muted small">Play something and its name will appear here.</span>}
          </div>
        </div>
      </header>

      {audioError && (
        <div className="alert err" role="alert">⚠️ <strong>Audio unavailable:</strong> {audioError} Try a current Chrome, Edge, Firefox or Safari, and reload the page. You can still explore the camera and loop controls.</div>
      )}

      <nav className="tabs" aria-label="Choose instrument">
        {([['piano', '🎹', 'Piano', '88 keys · tap fingertips'], ['guitar', '🎸', 'Guitar', '6 strings · fret + strum'], ['drums', '🥁', 'Drums', '8-piece kit · hand strikes']] as const).map(([id, ico, name, desc]) => (
          <button key={id} className={`tab ${instrument === id ? 'sel' : ''}`} onClick={() => setInstrument(id)} aria-pressed={instrument === id}>
            <span className="ico">{ico}</span><span className="name">{name}</span><div className="desc">{desc}</div>
          </button>
        ))}
      </nav>

      <section className="card" aria-label={`${instrument} instrument`}>
          <div className="camera-help">
            <label htmlFor="camera-gesture"><strong>Camera playing style</strong></label>
            <select id="camera-gesture" value={cameraGesture} onChange={e => setCameraGesture(e.target.value as 'pinch' | 'motion')}>
              <option value="pinch">Beginner: aim + pinch (recommended)</option>
              <option value="motion">Advanced: downward taps / strikes / strums</option>
            </select>
            <p><strong>1.</strong> Enable audio. <strong>2.</strong> Start camera. <strong>3.</strong> Show your whole hand with thumb and index apart. <strong>4.</strong> Aim your index at a highlighted target, hold briefly, then touch thumb + index together. Open them fully to play again.</p>
            <p>Piano / drums: either hand plays independently. Guitar chord mode: pinch either hand to strum; free mode: fret with one hand and pinch the other. Hovering never plays.</p>
            <div className="alert ok" role="status">{cameraFeedback}</div>
            <button className="btn sm" onClick={() => { ensureAudio(); setPresetId('threeOct'); setRangeStart(48); setRangeEnd(83); setCameraGesture('pinch'); }}>Beginner setup: enable audio + larger piano keys</button>
          </div>
        {instrument === 'piano' && (
          <PianoView gesture={cameraGesture} cameraStream={cameraStream} playArea={playArea} hands={pianoHands} targets={handTargets} sensitivity={sensitivity}
            rangeStart={rangeStart} rangeEnd={rangeEnd}
            activeMidis={activeMidis}
            targetMidi={pianoTarget?.midi ?? null}
            ambiguousMidi={pianoAmbiguous?.midi ?? null}
            onKeyDown={(m) => playLivePiano(m, 0.88)}
            onPreset={onPreset} presetId={presetId} onShift={onShift}
          />
        )}
        {instrument === 'guitar' && (
          <GuitarView cameraStream={cameraStream} playArea={playArea} hands={pianoHands}
            mode={gMode} onMode={setGMode}
            chord={chord} onChord={(c: ChordDef) => setChordId(c.id)}
            fretsByString={manualFrets}
            strummedStrings={strummedStrings}
            handFrets={handFrets}
            onCellClick={(s, f) => {
              setManualFrets((prev) => { const n = [...prev]; n[s] = f; return n; });
              if (!ensureAudio()) return;
              const n = guitarNote(s, f);
              audioRef.current!.playGuitar(n.midi, 0.85);
              flashStrings([s]);
              sayNote(`${n.name} · guitar string ${s + 1}, fret ${f}`);
              recordIfCapturing({ kind: 'guitar-note', instrument: 'guitar', midi: n.midi, velocity: 0.85, label: n.name });
            }}
            onStrum={() => doStrum('Strum button')}
            rightHanded={rightHanded} onRightHanded={setRightHanded}
            lastStrumLabel={lastStrumLabel}
          />
        )}
        {instrument === 'drums' && (
          <DrumsView gesture={cameraGesture} targets={fingerTargets} activePads={activePads} targetPad={drumTarget} onPad={(pad) => playLiveDrum(pad, 0.92)} showZones={showZones} onShowZones={setShowZones} />
        )}
        {fingerTargets.length > 0 && (
          <div className="small muted" aria-live="polite" style={{ marginTop: 8 }}>
            🎯 Targeting now:{' '}
            {fingerTargets.slice(0, 6).map((t) => (
              <span key={t.id} className="chip" style={{ marginRight: 6, ...(t.ambiguous ? { borderColor: '#9f1239', color: '#fda4af' } : t.extended ? { borderColor: 'var(--accent2)' } : {}) }}>
                {t.kind === 'pointer' ? '🖱️' : '🖐️'} {t.label}{t.ambiguous ? ' (between — waiting)' : ''}
              </span>
            ))}
          </div>
        )}
      </section>

      <section className="card" style={{ marginTop: 18 }} aria-label="Loop studio">
        <h2>🔁 Loop studio — record, repeat, save</h2>
        <p className="muted small" style={{ marginTop: 0 }}>
          Press <strong>● Record</strong>, play for a few bars, press <strong>⏹ Stop</strong> — then <strong>▶ Play loop</strong> repeats your performance at tempo.
          Record again <em>while it plays</em> (Overdub) to layer more notes. Quantize snaps notes to the 16th-note grid so loops stay tight.
        </p>
        <LoopBar
          engineRef={engineRef}
          bpm={bpm} onBpm={onBpm}
          beatsPerLoop={beatsPerLoop} onBeats={onBeats}
          quantize16={quantize16} onQuantize={(v) => { setQuantize16(v); if (engineRef.current) engineRef.current.quantize16 = v; }}
          metronome={metronome} onMetronome={(v) => { setMetronome(v); if (engineRef.current) engineRef.current.metronome = v; }}
          countIn={countIn} onCountIn={(v) => { setCountIn(v); if (engineRef.current) engineRef.current.countInBars = v ? 1 : 0; }}
          overdub={overdub} onOverdub={onOverdub}
          playing={playingUi} capturing={capturing} countInLeft={countInLeft}
          onPlay={onPlay} onStop={onStop} onRecordToggle={onRecordToggle} onClear={onClear}
          events={loopEvents}
          projectName={projectName} onProjectName={setProjectName}
          onDownloadJson={onDownloadJson} onOpenFile={onOpenFile}
          onSaveBrowser={onSaveBrowser} onLoadBrowser={onLoadBrowser} hasBrowserSave={hasBrowserSave}
          onExportWav={onExportWav} exporting={exporting}
          statusMsg={statusMsg}
        />
      </section>

      <div className="grid2">
        <section className="card" aria-label="Camera and calibration">
          <h2>📷 Camera &amp; calibration</h2>
          <CameraPanel onStream={setCameraStream}
            onFrame={handleFrame}
            playArea={playArea} onPlayAreaChange={setPlayArea}
            sensitivity={sensitivity} onSensitivityChange={setSensitivity}
            calibrationLabel={cameraGesture === 'pinch' ? 'Aim index finger · pinch thumb + index to play' : CAL_LABELS[instrument]}
          />
        </section>
        <aside className="card instructions" aria-label="How to play">
          <h2>▶ How to play — {instrument}</h2>
          {instructions[instrument]}
          <h3>Good tracking tips</h3>
          <ul>
            <li>Face a plain background, keep hands <strong>30–80&nbsp;cm</strong> from the camera, well lit.</li>
            <li>Keep the whole hand inside the orange calibration box.</li>
            <li>Make taps <strong>deliberate</strong>: raise, aim, tap down. Big &amp; clear beats fast &amp; tiny.</li>
            <li>Camera shaky on labels? Lower sensitivity and move slower.</li>
          </ul>
          <h3>Shortcuts</h3>
          <p className="small muted">No keyboard is needed to play. Buttons are all clickable/tappable; <kbd>Tab</kbd> reaches every control for keyboard users if wanted.</p>
        </aside>
      </div>

      <footer className="footer">
        <p><strong>Privacy:</strong> webcam frames are analysed locally by MediaPipe Hand Landmarker in this tab. No video or images are uploaded, stored, or added to any repository. The only downloads are this app’s code, the tracking library/model, and files <em>you</em> choose to export (project .json / audio .wav — music only, never video). Stop the camera anytime with the red <strong>Stop camera</strong> button.</p>
        <p><strong>Known limitations:</strong> hand tracking needs decent light and an uncluttered background; fingers can occlude each other (occluded fingertips may be incorrectly estimated by the model). Keep hands separated; crossing hands pauses uncertain tracking. Guitar free-fretting is best-effort — Chord mode + Strum is the reliable path. Piano camera lanes give black keys priority at their x-position; aim at white-key centers for white notes. Audio is synthesised (piano/guitar/drums are modelled, not sampled). See README for details.</p>
      </footer>
    </div>
  );
}
