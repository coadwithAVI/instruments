/** Equal-tempered, A4=440 Hz piano-like synthesis shared by live and WAV output.
 * No samples, pitch shifting, detuning, or sub-octave hammer oscillator.
 */
import { midiToFreq } from './music';
export function renderPianoNote(ctx: BaseAudioContext, dest: AudioNode, midi: number, when: number, velocity = .85): void {
  if (!Number.isInteger(midi) || midi < 21 || midi > 108) return;
  const fundamental = midiToFreq(midi);
  const decay = Math.max(.8, 3.8 - (midi - 21) * .025);
  const partials = [1, .22, .09, .035];
  partials.forEach((amplitude, index) => {
    const frequency = fundamental * (index + 1);
    if (frequency >= ctx.sampleRate / 2) return;
    const oscillator = ctx.createOscillator();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(frequency, when);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, when);
    gain.gain.linearRampToValueAtTime(.35 * Math.max(0, Math.min(1, velocity)) * amplitude, when + .006);
    gain.gain.exponentialRampToValueAtTime(.00001, when + decay / (1 + index * .4));
    oscillator.connect(gain);
    gain.connect(dest);
    oscillator.start(when);
    oscillator.stop(when + decay + .05);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
  });
}
