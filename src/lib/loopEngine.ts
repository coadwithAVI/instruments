/**
 * Loop transport + scheduler. Framework-agnostic; driven by the AudioContext clock.
 *
 * - Lookahead scheduling (25ms timer, 140ms ahead) so playback is sample-accurate
 *   and does not depend on React re-renders.
 * - Count-in: 1 bar of metronome before recording begins (transport still runs,
 *   but events are only accepted after the count-in ends).
 * - Recorded beats are quantised to 16ths when enabled.
 */
import { quantizeBeat, makeEventId, type LoopEvent } from './project';

export interface LoopEngineOpts {
  getCtxTime: () => number;
  onFireEvent: (ev: LoopEvent) => void; // play sound + highlight (no re-record)
  onMetronome: (beatInLoop: number, accent: boolean, when: number) => void;
  onCountInBeat?: (beatsLeft: number) => void;
}

export class LoopEngine {
  bpm = 100;
  beatsPerLoop = 4;
  quantize16 = true;
  metronome = true;
  countInBars = 1;

  events: LoopEvent[] = [];
  playing = false;
  recording = false; // accepting events (post count-in)
  private countInUntilBeatPos = -1; // absolute beat position when count-in finishes; -1 = no count-in

  private startCtxTime = 0; // ctx time at loop beat 0 of iteration 0
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextBeatToSchedule = 0; // absolute beat index (monotonic)
  private lastCountInBeat = -1;

  constructor(private opts: LoopEngineOpts) {}

  get secPerBeat() { return 60 / this.bpm; }
  get loopSec() { return this.beatsPerLoop * this.secPerBeat; }

  /** Current beat position within the loop (0..beatsPerLoop), or null when stopped. */
  positionBeat(): number | null {
    if (!this.playing) return null;
    const elapsed = this.opts.getCtxTime() - this.startCtxTime;
    if (elapsed < 0) return 0;
    const beats = elapsed / this.secPerBeat;
    return ((beats % this.beatsPerLoop) + this.beatsPerLoop) % this.beatsPerLoop;
  }

  /** Absolute beat position since transport start (for count-in logic). */
  private absoluteBeat(): number {
    return (this.opts.getCtxTime() - this.startCtxTime) / this.secPerBeat;
  }

  start(withCountIn = false) {
    if (this.playing) return;
    this.playing = true;
    this.startCtxTime = this.opts.getCtxTime();
    this.nextBeatToSchedule = 0;
    this.lastCountInBeat = -1;
    const hasCountIn = withCountIn && this.countInBars > 0;
    this.countInUntilBeatPos = hasCountIn ? this.beatsPerLoop * this.countInBars : -1;
    this.recording = hasCountIn ? false : this.wantsRecording;
    this.timer = setInterval(() => this.schedule(), 25);
    this.schedule();
  }

  /** Set whether live playing should be captured (record / overdub). */
  wantsRecording = false;
  setRecordingCapture(on: boolean) {
    this.wantsRecording = on;
    if (on && !this.playing) this.start(true);
    else if (on && this.playing && this.countInUntilBeatPos < 0) this.recording = true;
    else if (!on) this.recording = false;
  }

  stop() {
    this.playing = false;
    this.recording = false;
    this.wantsRecording = false;
    this.countInUntilBeatPos = -1;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }

  clearEvents() { this.events = []; }

  /** Record a live note. Returns the stored event, or null if not currently capturing. */
  recordEvent(ev: Omit<LoopEvent, 'id' | 'beat'>): LoopEvent | null {
    if (!this.playing || !this.recording) return null;
    const pos = this.positionBeat();
    if (pos == null) return null;
    const beat = quantizeBeat(pos, this.quantize16, this.beatsPerLoop);
    const stored: LoopEvent = { ...ev, id: makeEventId(), beat };
    this.events = [...this.events].sort((a, b) => a.beat - b.beat);
    this.events.push(stored);
    this.events.sort((a, b) => a.beat - b.beat);
    return stored;
  }

  private schedule() {
    if (!this.playing) return;
    const now = this.opts.getCtxTime();
    // Recording follows the real clock, never the lookahead scheduling horizon.
    if (this.countInUntilBeatPos >= 0 && this.absoluteBeat() >= this.countInUntilBeatPos) {
      this.countInUntilBeatPos = -1;
      this.recording = this.wantsRecording;
    }
    const horizon = now + 0.16;
    // Schedule events & metronome for absolute beats whose time < horizon.
    for (;;) {
      const beatAbs = this.nextBeatToSchedule;
      const when = this.startCtxTime + beatAbs * this.secPerBeat;
      if (when > horizon) break;

      const inCountIn = this.countInUntilBeatPos >= 0 && beatAbs < this.countInUntilBeatPos;
      const beatInLoop = ((beatAbs % this.beatsPerLoop) + this.beatsPerLoop) % this.beatsPerLoop;

      // count-in callback (UI countdown)
      if (inCountIn && beatAbs !== this.lastCountInBeat) {
        this.lastCountInBeat = beatAbs;
        this.opts.onCountInBeat?.(this.countInUntilBeatPos - beatAbs);
      }
      if (inCountIn && beatAbs >= this.countInUntilBeatPos - 1) {
        // recording begins at the bar line after the next beat boundary —
        // handled below by flipping the flag once we pass the count-in end.
      }

      // Metronome: always during count-in; during playback only if enabled.
      if (inCountIn || this.metronome) {
        this.opts.onMetronome(beatInLoop, beatInLoop === 0, when);
      }

      if (!inCountIn) {
        // Fire all events whose beat falls in [beatAbs, beatAbs+1)
        for (const ev of this.events) {
          if (ev.beat >= beatInLoop && ev.beat < beatInLoop + 1) {
            const evWhen = this.startCtxTime + (beatAbs - beatInLoop + ev.beat) * this.secPerBeat;
            if (evWhen >= now - 0.05) this.onFireEventAt?.(ev, evWhen);
          }
        }
      }
      this.nextBeatToSchedule++;
      // Safety: never spin forever if clock stalls.
      if (this.nextBeatToSchedule > 100000) break;
    }
  }

  // Optional richer callback assigned by the app (schedule at exact ctx time).
  onFireEventAt?: (ev: LoopEvent, when: number) => void;
}
