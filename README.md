# Hands-On Instruments

React + TypeScript + Vite virtual piano, guitar and drum loop studio. Web Audio synthesis and browser-local MediaPipe tracking. No accounts, microphone or physical instrument needed.

## Download and run

Open [`standalone/Hands-On-Instruments.html`](standalone/Hands-On-Instruments.html) on GitHub and click **Download raw file**. Save the `.html`, then double-click it in current Chrome/Edge. Download a fresh copy after updates; older local files do not update automatically. Do not save the GitHub code-view page.

The single HTML embeds application JS/CSS and synthesized sounds. Mouse/touch, recording, JSON projects and WAV export work offline. Camera tracking requires internet for MediaPipe/WASM/model downloads. Some browsers restrict camera/CDN access from `file://`; use HTTPS or serve its folder:

```sh
python3 -m http.server 8000
# Visit http://localhost:8000/Hands-On-Instruments.html
```

## Develop and verify

Requires Node.js 22 and npm.

```sh
npm ci
npm run dev
npm test
npm run build
npm run preview
npm run test:standalone
```

Build creates `dist/index.html`, versioned `standalone/Hands-On-Instruments.html`, and an ignored attachment copy under `downloads/`. Deploy `dist/` to an HTTPS static host. Servers bind to 0.0.0.0 for previews.

## Camera setup

1. Enable sound with a click (browser autoplay policy).
2. Start camera explicitly and grant permission. Clear errors explain denial, missing cameras and model-loading failure.
3. Keep hands separated, well lit, fully in view, roughly 30–80 cm away. Drag orange calibration corners to cover your playing area. Mirrored video and instrument coordinates agree.
4. Use **Beginner setup** for larger piano keys. The complete 88-key overview stays visible. Sensitivity adjusts press travel and motion thresholds.
5. Stop camera or close the tab to end the stream. Video is never uploaded, stored or recorded. No analytics or music uploads.

## Piano — independent finger presses, no pinching

**Piano does not use pinch controls.** Aim each fingertip at a highlighted key, hold your palms fairly still, then lower/curl fingers independently toward their knuckles to press. Lift fingers to re-arm. Multiple fingers on both hands can play together; there is no single-hand or single-note lock. Duplicate hits on the same key within a single frame are merged.

Press motion is measured relative to each finger's knuckle, normalized by palm width, rather than requiring every finger to cross one global line. Raw landmarks drive presses; smoothed landmarks show your hands. Velocity, travel, per-finger cooldown and lift-to-rearm reject static hovering and slow drift. Whole-palm translation alone is not a press. A webcam approximates motion, **not physical contact or pressure**. Keep the camera facing your fingers so curling visibly moves fingertips down toward knuckles; curling purely toward the lens may not register.

All 88 keys A0–C8 fit the default screen. Range presets and octave shifts remain; narrow ranges are more accurate. Camera lanes prioritize black keys at their horizontal positions; aim at white-key centers for white notes. Ambiguous boundaries remain silent. Direct pointer keys use actual black/white geometry. Click or hold/drag to test.

Live hand skeletons and an optional translucent mirrored webcam layer appear over the keyboard. This includes background, not segmented hands. Piano audio is synthesized in `src/lib/pianoVoice.ts`, equal tempered at A4=440 Hz; live playback and WAV use the same voice.

## Guitar

Standard tuning E2–A2–D3–G3–B3–E4; open strings through fret 15. **Chord mode:** choose a named chord, open thumb + index, aim inside the playing area briefly, then pinch either hand to strum. Release fully before repeating. Guitar-only aim-and-pinch is restored as the default; select Downward swipe in guitar controls to use the other gesture. One visible hand is enough. **Free fretting:** hold fingertips over string/fret grid positions with one hand, then use the selected gesture with the other hand to strum. A handedness toggle swaps preferred roles; roles attach to stable hand identities. Selected notes/frets and strummed strings are shown. If detailed fretting is unreliable, use Chord mode.

A translucent mirrored camera image and hand outlines overlay the fretboard; toggle the camera layer as needed. Click fret positions and the Strum button for pointer fallback. No selected frets in free mode means open strings. Free fretting is a virtual rectangular grid, not reconstruction of a real guitar grip.

## Drums

Labeled kick, snare, hi-hat, tom1, tom2, floor tom, crash and ride. Strike down with either index finger, or use a closed-fist palm strike, then lift to repeat. Each hand can play a different pad. Kick is hand-playable, no pedal. Rectangular camera zones, target outlines and cursors identify intended pads; gaps/borders remain silent. Tap pads directly for mouse/touch testing.

## Recording, saving and export

Set BPM (30–300), loop length, count-in/metronome and optional sixteenth quantization. Record after the count-in; captured beat-position events repeat. Record again pauses capture while the loop plays. Enable Overdub and Record to add notes. Stop halts transport, Clear deletes notes. Tempo changes restart transport; shortening a loop removes events beyond its end. Count-in lasts one selected loop length.

Download/open JSON saves validated note/drum events, beat timing, tempo, loop length, quantization, metronome, selected instrument, volume and sensitivity. Browser save/load uses localStorage on this origin; use JSON for portable backups. Range, calibration, guitar UI choices, count-in and overdub are session controls and not persisted. Users' compositions are never automatically added to GitHub.

Export WAV renders two loop repetitions plus 1.2 seconds of release, stereo 44.1 kHz PCM-16 `.wav`, without count-in/metronome. Export uses fixed render gain, not the live volume slider. Noise-based drums vary between renders. This is audio, not MIDI.

## Tracking and limitations

Identity matching precedes smoothing, so changing MediaPipe result order does not swap hands. Overlap/uncertain identities reset rather than transfer gesture state. Tracking supports at most two hands. Occluded fingertips may still be incorrectly estimated by MediaPipe: the available handedness confidence gate is not a per-finger visibility guarantee. Stop and reposition if highlights are wrong.

Capture requests 640×480 at up to 60 FPS; device support varies. Inference processes only new frames, capped near 30 FPS. Display interpolation runs on animation frames, and measured inference FPS is shown. Synchronous inference can still block slow devices. Interpolation cannot restore missing camera frames. Gesture comfort, audible latency and actual camera accuracy require real-hardware testing.

Fixed-envelope sounds do not model held physical keys, pressure, sustain pedal or note-off. Already scheduled sounds may ring briefly after Stop. Background browser throttling can disrupt loops. Full 88 is dense on small screens; choose a narrower range for precision.

## Packaging, tests and licenses

Vite uses relative base paths, IIFE output, no CSS code splitting and `vite-plugin-singlefile`. Packaging moves the classic inline script after the root DOM and rejects external app scripts/styles, module preloads and split asset paths. JavaScript is inserted with a replacement callback so literal dollar sequences cannot corrupt the bundle. A static startup notice and React error boundary prevent unexplained empty startup screens.

Each build runs the actual generated HTML in jsdom for file:// and HTTPS URLs: React mount, 88 keys, switching all instruments, no runtime errors, and no unsolicited camera access. This is not a physical-camera or actual-browser audio test. Unit tests cover music/frequencies, audio connections, maps/borders, independent finger presses and multi-hand identities, hover suppression/re-arm, loop clocks/count-in, project validation/save-load, WAV, and packaging regressions.

All audio is synthesized locally (harmonic piano, Karplus–Strong guitar, oscillator/noise drums). No third-party audio samples, photos or image assets are used. MediaPipe Tasks Vision 0.10.14 (Apache-2.0 library) downloads from jsDelivr and the pretrained model from Google's MediaPipe model host; assets retain upstream terms. Dependencies retain their upstream licenses. Camera mode needs `cdn.jsdelivr.net` and `storage.googleapis.com`; no offline model cache is provided.
