# Hands-On Instruments

A browser-based piano, guitar and drum loop studio. React + TypeScript + Vite, MediaPipe Hand Landmarker, and synthesized Web Audio. No server, accounts, microphone, samples, or physical instrument required.

## Download and open — no installation

Download **[Hands-On-Instruments.html](downloads/Hands-On-Instruments.html)** from the task's downloadable files and double-click it to open in your browser. All application JavaScript/CSS and synthesized sounds are in this one file; Node/npm is not needed to use it. Enable audio with a click. Mouse/touch instruments, loops, JSON saving and WAV export work without a server or internet.

Webcam tracking still downloads MediaPipe/WASM/model assets, so it requires internet access. Some browsers block camera or remote module access from `file://` pages. If Start camera fails in the downloaded file, use the HTTPS live app or serve the same file on localhost (for example `python3 -m http.server 8000` in its folder), then open `http://localhost:8000/Hands-On-Instruments.html`. Camera access cannot be guaranteed for every browser by double-click alone. This is a portable HTML app, not a native Windows/macOS installer.

`npm run build` regenerates `dist/index.html`, the repository-distributable **[`standalone/Hands-On-Instruments.html`](standalone/Hands-On-Instruments.html)**, and `downloads/Hands-On-Instruments.html` for task attachments. The `standalone/` HTML is intentionally included in source control so GitHub can deliver the actual file. `dist/` and attachment copies remain ignored.

### GitHub download mechanism

After this branch is committed and pushed, open `standalone/Hands-On-Instruments.html` on GitHub and use **Download raw file**. Save it with the `.html` extension, then double-click the saved file. A repository `blob` page is not the application itself. The raw-file URL for this branch will be:

```text
https://raw.githubusercontent.com/coadwithAVI/instruments/refs/heads/arena/2d1a833b-instruments/standalone/Hands-On-Instruments.html
```

This URL is only published after a push; local workspace files do not automatically appear at GitHub URLs. Private repositories require GitHub access. Raw response headers/browser behavior can vary: a raw URL may display text instead of forcing download. Use GitHub's Download raw file button or Save link as in that case; do not save the GitHub repository page as HTML.

### Packaging guarantees

Vite bundles the application as an **IIFE** (`format: 'iife'`, `inlineDynamicImports: true`), with `base: './'`, a large inline asset limit, and CSS code splitting disabled. `vite-plugin-singlefile` embeds JS/CSS and removes the module preload loader. `scripts/package-download.mjs` then uses `scripts/standalone-html.mjs` to:

- remove Vite's module/crossorigin attributes from the inline IIFE;
- move the classic script to the end of the body, after React's root element;
- parse the script as classic JavaScript without executing it;
- reject external script tags, stylesheet links, module preloads, split `assets/` paths, or multiple app scripts;
- write identical, double-clickable HTML copies for distribution.

These guarantees cover **application assets**, not optional runtime hand tracking. MediaPipe's dynamic CDN import, WASM and model downloads are deliberately retained and documented; they are loaded only after Start camera. This is not a zero-network offline hand-tracking bundle.

## Install and run

Requires Node.js 22 (or a compatible current LTS) and npm.

```sh
npm ci
npm run dev
# Open the URL printed by Vite (normally http://localhost:5173)
npm test
npm run build
npm run preview
```

Deploy `dist/` to an HTTPS static host. Camera access requires HTTPS or localhost, a webcam, and browser permission. Current desktop Chrome/Edge are recommended; Safari/Firefox support depends on WebAssembly, camera and Web Audio availability. On phones, use landscape orientation and allow extra room for your hands. Audio must be enabled by a user click because browsers block autoplay.

## First session / calibration

1. Enable audio, set a comfortable volume, and choose Piano, Guitar, or Drums.
2. Choose **Start camera**. Only this button requests permission. Denied permission, no camera, and model-loading failures show an explanation; mouse/touch controls remain usable.
3. In good lighting, put your entire hands in view. Drag the orange calibration corners to cover a comfortable playing rectangle. Its left/right and top/bottom map directly to the selected instrument; both the video and hand coordinates are mirrored. Video fills the preview so landmark coordinates do not suffer from cropping offsets.
4. In the default **Beginner: aim + pinch** style, open thumb and index fully, aim the index at a cyan target, hold briefly (120 ms), then touch thumb + index together. Release fully to repeat. Each hand works independently. The readiness panel tells you what to do next. The **Beginner setup** button enables audio and enlarges piano keys; the complete keyboard overview remains visible. You can instead select **Advanced: downward taps / strikes / strums**. Aim and check the target before moving downward. Start with a narrow piano range and medium sensitivity. Raise your hand/finger between strikes. Increase sensitivity for lighter taps, decrease it to reject jitter.
5. Use **Stop camera** to end the stream, or close the tab. No webcam frames are recorded, uploaded or stored.

### Piano

The default view shows all 88 notes A0–C8 fitted to the screen without horizontal scrolling. A full-keyboard overview stays visible even when choosing a narrower range. Octave-range presets and octave shifts are retained. In Beginner mode, each hand’s index finger aims horizontally across the active range; pinch thumb + index to play one note per hand, allowing two-note combinations with both hands. There is no extension/velocity gate in this mode. For multi-finger chords, choose Advanced mode. In Advanced mode, camera fingertips map horizontally across the active range. Aim at the center of a white key, or a black-key horizontal lane, then deliberately tap downward across the dashed line. Camera black-key lanes take priority at the tap line (which remains inside the black-key region); white-key centers remain available. Reaching below the black-key picture does not change a camera lane to white mid-tap. Lift above the re-arm line before the next tap. Multiple extended fingertips can play chords. Hovering or creeping slowly through the line does not play.

Direct pointer taps on the keys use the actual black/white key geometry. Hold and drag for glissando. Full 88 is playable but dense for webcam targeting—use a narrower range for precision. Live hand skeletons and fingertip dots are drawn directly over the keys using the same calibration coordinates as note detection. The optional translucent camera layer shows your actual mirrored hands over the keys; its crop follows calibration, and it turns off with Stop camera. It includes the camera background, not AI background removal.

### Guitar

In default Beginner mode, Chord mode accepts a pinch from **either hand**, even with only one hand visible. Open thumb/index, hold inside the calibration box briefly, and pinch to strum. In Free mode, one hand selects frets while the other pinches to strum; roles stay attached to tracked identities, not changing array positions. Advanced mode retains downward palm strums and now allows one-hand chord strumming too.


Standard tuning, low to high: E2–A2–D3–G3–B3–E4. The labeled fretboard includes open strings and frets 1–15. In free-fretting mode, fingertips select string/fret positions; the other hand makes a downward palm swipe in the right half of the playing area to strum. Choose the handedness toggle to swap fretting and strumming hands. Selected string/fret/note chips identify the result. This is a virtual rectangular grid, not 3D reconstruction of a physical guitar grip.

**Recommended fallback:** choose Chord mode, select a named chord, then use the other hand to strum. This avoids unreliable individual-finger occlusion. Without a camera, click fret positions/chords and the Strum button, or hold and swipe on the preview's right side. With no frets selected, free mode strums open strings.

### Drums

In Beginner mode, aim either index finger inside a clear drum zone and pinch to hit it, including kick. Open before repeating. Both hands can play different pads together. In Advanced mode, the index acts as one striker per hand (or the palm when making a fist), avoiding five accidental hits from one hand movement.

The labeled kit contains kick, snare, hi-hat, two rack toms, floor tom, crash and ride. Enable **Show camera strike zones** to see the exact rectangular mapping. Aim an extended fingertip at a zone and strike downward; lift to re-arm. A downward fist/palm pump can also strike a clear zone, including the kick—no pedal needed. Zone borders and empty gaps remain silent. Tap the kit directly for mouse/touch testing.

### Accuracy and feedback

Targets have cyan outlines; triggered notes/pads flash and appear in the last-note readout. Exponential smoothing, velocity thresholds, boundary ambiguity rejection, per-finger cooldowns and re-arming suppress accidents. Hands below the confidence gate are ignored, not guessed. Hand identities are matched by wrist proximity before smoothing or gesture detection. MediaPipe result-order changes do not swap gesture state. When hands overlap or identity is uncertain, control resets and waits for open hands rather than transferring a held pinch. Fast jumps, complete occlusion or crossed hands can still interrupt tracking; keep hands separated. Pinches require a stable unambiguous target and a fresh release, with hysteresis and a short cooldown. Hands reappearing already pinched cannot play until released.

The MediaPipe score exposed here is handedness confidence, **not per-finger visibility confidence**; occluded fingertips can still be estimated incorrectly by the model. Stop/reposition if the displayed target is wrong. Tracking is not suitable for safety-critical or precision MIDI use.

## Loops, saving and export

- Set BPM (30–300), loop length, count-in and metronome. The count-in lasts one selected loop length.
- Press Record, wait for the count-in, then play. Notes are stored as beat positions and repeat. Optional quantization snaps to sixteenth notes.
- Record again pauses capture without stopping playback. Enable Overdub and Record to add more notes. Stop halts transport; Clear removes notes. A tempo change restarts the transport at the new tempo; shortening the loop removes events beyond its new end.
- Download project saves a versioned `.json` with note/drum events, beat positions, tempo, loop length, quantization, metronome, selected instrument, volume and sensitivity. Open project file validates and restores it. Browser save/load uses localStorage on this browser/origin; download JSON for portability or backups. Range/calibration, guitar UI selection, count-in and overdub preferences are session controls and are not persisted.
- **Export WAV** renders two loop repetitions plus a 1.2-second release tail, stereo 44.1 kHz PCM-16 `.wav`. This is audio, not MIDI; it excludes metronome/count-in. Synthesized drums include random noise so repeat renders need not be bit-identical. Export uses a fixed render gain rather than the live volume slider.

No music or camera data is automatically written to the source repository. JSON downloads and browser saves happen only through their labeled controls.

## Architecture and licenses

- `src/App.tsx`: state, gesture-to-event wiring, save/open, offline rendering.
- `src/components/`: instrument views, camera/calibration and loop controls.
- `src/lib/`: pure geometry/music/gesture logic, MediaPipe adapter, Web Audio synthesis, beat-clock loop scheduler, project validation and WAV encoder.
- `tests/`: mapping, chords, gesture anti-hover/re-arm, quantization/project round-trips, synthesis/WAV and fake-clock tempo/count-in tests.

All instrument audio is synthesized in this repository: equal-tempered harmonic piano (A4 = 440 Hz, no detuning or sub-octave thump), Karplus–Strong plucked guitar and oscillator/noise drums. **No third-party audio samples or sample licenses are required.** MediaPipe Tasks Vision 0.10.14 is loaded from jsDelivr (Apache-2.0 library); the pretrained Hand Landmarker model is downloaded from Google's MediaPipe model host. Those assets retain their upstream terms. React, Vite, TypeScript and Vitest retain their respective upstream licenses. No third-party photos or image assets are used. `src/lib/pianoVoice.ts` is the dedicated pitch-accurate piano voice shared by live audio and WAV export. Regression tests verify A0/C4/A4/C8 frequencies and every oscillator → gain → output connection.

The app requests the MediaPipe module/WASM and model only when starting the camera. Your browser therefore needs access to `cdn.jsdelivr.net` and `storage.googleapis.com` for hand tracking; frames stay local. If blocked, use pointer mode. There is no analytics, upload endpoint, service worker or offline asset cache in this app.

## Verification and limitations

Run `npm test` and `npm run build`. Automated tests cover note names/frequencies, piano key boundaries, guitar tuning/fretting/chords, drum borders, independent fingers, no-trigger hovering/slow motion, intentional tap/strike and re-arm, pointer hover suppression, WAV header, project validation/save-load, and loop repetition at 60/120/180 BPM with count-in capture gating.

The loop scheduler uses the audio clock with lookahead scheduling. Browser suspension/background throttling, camera frame rate and device audio latency can affect performance. Already scheduled audio may ring briefly after Stop. Sounds use fixed envelopes, not sustained note-off/pedal modeling. Guitar has 15 frets rather than a full 24-fret neck. MediaPipe detects at most two hands; index ordering changes, self-occlusion, poor light and overlapping fingers may cause incorrect targeting. No reliable per-landmark occlusion score is available. Camera processing runs on the main thread and can be expensive on slower devices.

Actual webcam accuracy, permission dialogs, physical gesture comfort, audible latency and browser/device compatibility require manual testing with real hardware. Unit tests are not a substitute for that check. Suggested smoke test: enable audio, hover without sound, deliberately tap each instrument, record a four-beat loop, listen for several repetitions, download/open JSON, and export/listen to WAV; deny camera permission and verify pointer fallback as well.

### Assisted pinch lock and smoother tracking

A pinch now tolerates small index movement (up to 6.5% of the calibrated area) after a clear target has been acquired while open. It plays that previously selected target, not a newly crossed neighboring key. Large jumps, leaving the area, a lost hand, or arriving already pinched do not play. Pinch sensitivity is more forgiving; raw thumb/index landmarks drive the closure detector so display smoothing cannot hide the squeeze. Mere hovering still never plays.

The guitar now has an optional translucent mirrored webcam image and hand skeletons over its playing grid, calibrated like piano. This includes the background, not a segmented hand cutout.

Camera capture requests 640×480 at up to 60 FPS (device permitting). Inference processes only new video frames and is capped near 30 FPS to avoid redundant CPU work. Display positions use time-based interpolation on animation frames. The camera status reports measured inference FPS, not guaranteed camera/display FPS. Synchronous MediaPipe inference can still block painting on slow devices; interpolation does not recover frames a camera never captured. Real-hardware smoothness and gesture feel still require manual verification.

### Standalone startup regression checks

The HTML packager uses a replacement callback to insert bundled JavaScript literally. Using a replacement string interprets JavaScript's `$&`, `$$`, and related sequences as replacement directives, which previously corrupted the final HTML and caused a blank page despite a successful compilation. A unit regression test covers these sequences.

`npm run build` now also executes the final packaged HTML in jsdom using both `file://` and HTTPS document URLs. It checks that React mounts, all 88 keys appear, every instrument tab renders, no runtime errors occur, and no camera permission is requested on startup. `npm run test:standalone` repeats this check on the current artifact. This is a DOM-runtime test, not a real-browser webcam or Web Audio test. A static startup notice and React error boundary make future startup failures visible instead of leaving an empty screen.
