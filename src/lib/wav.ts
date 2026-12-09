/** WAV (PCM-16) encoder. Pure: Float32 channels -> ArrayBuffer. Unit-tested. */

export function encodeWav(channels: Float32Array[], sampleRate: number): ArrayBuffer {
  const numCh = Math.max(1, channels.length);
  const numFrames = channels[0]?.length ?? 0;
  const bytesPerSample = 2;
  const blockAlign = numCh * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (off: number, s: string) => { for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)); };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numCh, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let off = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < numCh; ch++) {
      const s = Math.max(-1, Math.min(1, channels[ch][i] ?? 0));
      view.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      off += 2;
    }
  }
  return buffer;
}

/** Karplus-Strong plucked-string samples (pure DSP, also unit-tested). */
export function karplusStrongSamples(freq: number, sampleRate: number, seconds: number, brightness = 0.5): Float32Array {
  const len = Math.floor(sampleRate * seconds);
  const out = new Float32Array(len);
  const period = Math.max(2, Math.round(sampleRate / freq));
  // noise burst for one period
  for (let i = 0; i < period && i < len; i++) out[i] = Math.random() * 2 - 1;
  const damp = 0.996 - brightness * 0.004; // higher brightness -> decays a touch slower/brighter
  for (let i = period; i < len; i++) {
    const a = out[i - period];
    const b = out[i - period + 1] ?? a;
    out[i] = damp * 0.5 * (a + b);
  }
  // gentle fade at the very end to avoid clicks
  const fade = Math.min(len, Math.floor(sampleRate * 0.02));
  for (let i = 0; i < fade; i++) {
    const g = i / fade;
    out[len - 1 - i] *= g;
  }
  return out;
}
