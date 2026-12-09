/**
 * Synthesised instruments via Web Audio. No sample files (nothing to license).
 * Every voice is a function of (ctx, destination, when, velocity) so the SAME
 * code renders live playback and the offline WAV export of a loop.
 */
import { midiToFreq } from './music';
import { karplusStrongSamples } from './wav';
import type { DrumPadId } from './drumMap';

function noiseBuffer(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

function envGain(ctx: BaseAudioContext, dest: AudioNode, when: number, peak: number, decaySec: number): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, when);
  g.gain.linearRampToValueAtTime(peak, when + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, when + decaySec);
  g.connect(dest);
  return g;
}

export { renderPianoNote } from './pianoVoice';
import { renderPianoNote } from './pianoVoice';

export function renderGuitarNote(ctx: BaseAudioContext, dest: AudioNode, midi: number, when: number, velocity = 0.85): void {
  const freq = midiToFreq(midi);
  const samples = karplusStrongSamples(freq, ctx.sampleRate, 2.2);
  const buf = ctx.createBuffer(1, samples.length, ctx.sampleRate);
  buf.getChannelData(0).set(samples);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const g = ctx.createGain();
  g.gain.value = 0.85 * velocity;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 6500;
  src.connect(lp); lp.connect(g); g.connect(dest);
  src.start(when);
}

export function renderStrum(ctx: BaseAudioContext, dest: AudioNode, midis: number[], when: number, velocity = 0.85, strumMs = 38): void {
  midis.forEach((m, i) => renderGuitarNote(ctx, dest, m, when + (i * strumMs) / 1000, velocity));
}

export function renderDrum(ctx: BaseAudioContext, dest: AudioNode, pad: string, when: number, velocity = 0.9): void {
  const v = velocity;
  switch (pad as DrumPadId) {
    case 'kick': {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(150, when);
      o.frequency.exponentialRampToValueAtTime(42, when + 0.12);
      const g = envGain(ctx, dest, when, 0.95 * v, 0.34);
      o.connect(g); o.start(when); o.stop(when + 0.4);
      const click = ctx.createBufferSource(); click.buffer = noiseBuffer(ctx, 0.03);
      const cg = envGain(ctx, dest, when, 0.18 * v, 0.03);
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1200;
      click.connect(hp); hp.connect(cg); click.start(when);
      break;
    }
    case 'snare': {
      const n = ctx.createBufferSource(); n.buffer = noiseBuffer(ctx, 0.22);
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 0.7;
      const g = envGain(ctx, dest, when, 0.55 * v, 0.18);
      n.connect(bp); bp.connect(g); n.start(when);
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = 190;
      const og = envGain(ctx, dest, when, 0.4 * v, 0.09);
      o.connect(og); o.start(when); o.stop(when + 0.12);
      break;
    }
    case 'hihat': {
      const n = ctx.createBufferSource(); n.buffer = noiseBuffer(ctx, 0.09);
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7500;
      const g = envGain(ctx, dest, when, 0.32 * v, 0.07);
      n.connect(hp); hp.connect(g); n.start(when);
      break;
    }
    case 'tom1': case 'tom2': case 'floor': {
      const base = pad === 'tom1' ? 175 : pad === 'tom2' ? 135 : 95;
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(base * 1.4, when);
      o.frequency.exponentialRampToValueAtTime(base, when + 0.09);
      const g = envGain(ctx, dest, when, 0.7 * v, 0.42);
      o.connect(g); o.start(when); o.stop(when + 0.5);
      break;
    }
    case 'crash': {
      const n = ctx.createBufferSource(); n.buffer = noiseBuffer(ctx, 1.6);
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 5200;
      const g = envGain(ctx, dest, when, 0.5 * v, 1.5);
      n.connect(hp); hp.connect(g); n.start(when);
      break;
    }
    case 'ride': {
      const n = ctx.createBufferSource(); n.buffer = noiseBuffer(ctx, 0.7);
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 6000;
      const g = envGain(ctx, dest, when, 0.38 * v, 0.65);
      n.connect(hp); hp.connect(g); n.start(when);
      // metallic ping
      [523, 741, 987].forEach((f, i) => {
        const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f * 1.7;
        const og = envGain(ctx, dest, when, 0.045 * v / (i + 1), 0.3);
        o.connect(og); o.start(when); o.stop(when + 0.35);
      });
      break;
    }
    default: break;
  }
}

export function renderClick(ctx: BaseAudioContext, dest: AudioNode, when: number, accent = false): void {
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.value = accent ? 1568 : 1046;
  const g = envGain(ctx, dest, when, accent ? 0.28 : 0.18, 0.06);
  o.connect(g); o.start(when); o.stop(when + 0.09);
}

/** Live audio engine (created on first user gesture so the AudioContext can start). */
export class AudioEngine {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  private _volume = 0.8;

  ensure(): AudioContext {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) throw new Error('Web Audio is not available in this browser.');
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this._volume;
      // gentle compressor prevents clipping when many fingers/chords stack
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -18; comp.ratio.value = 8; comp.attack.value = 0.003; comp.release.value = 0.24;
      this.master.connect(comp); comp.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  setVolume(v: number) {
    this._volume = Math.max(0, Math.min(1, v));
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this._volume, this.ctx.currentTime, 0.02);
  }
  get volume() { return this._volume; }
  get now() { return this.ctx ? this.ctx.currentTime : 0; }

  playPiano(midi: number, velocity = 0.85, when?: number) {
    const ctx = this.ensure();
    renderPianoNote(ctx, this.master!, midi, when ?? ctx.currentTime, velocity);
  }
  playGuitar(midi: number, velocity = 0.85, when?: number) {
    const ctx = this.ensure();
    renderGuitarNote(ctx, this.master!, midi, when ?? ctx.currentTime, velocity);
  }
  playStrum(midis: number[], velocity = 0.85, when?: number, strumMs = 38) {
    const ctx = this.ensure();
    renderStrum(ctx, this.master!, midis, when ?? ctx.currentTime, velocity, strumMs);
  }
  playDrum(pad: string, velocity = 0.9, when?: number) {
    const ctx = this.ensure();
    renderDrum(ctx, this.master!, pad, when ?? ctx.currentTime, velocity);
  }
  playClick(accent = false, when?: number) {
    const ctx = this.ensure();
    renderClick(ctx, this.master!, when ?? ctx.currentTime, accent);
  }
}
