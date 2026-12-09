/**
 * MediaPipe Hand Landmarker wrapper.
 *
 * Privacy: video frames are processed locally in the browser and never leave
 * the device. The library + model are loaded from the MediaPipe CDN at runtime
 * (no webcam data is ever uploaded — only the library/model files download).
 *
 * Coordinates: MediaPipe returns landmarks in raw camera space. We immediately
 * mirror them (x -> 1-x) so EVERYTHING downstream (preview drawing, calibration
 * box, instrument mapping, mouse fallback) shares one mirrored coordinate
 * system — the same one the user sees.
 */
import { HandIdentityTracker } from './cameraControls';
import type { Pt } from './gestures';

export interface TrackedHand {
  id?: string;
  rawLandmarks?: Pt[];
  /** 21 landmarks in MIRRORED display space (x: 0 left .. 1 right as user sees it) */
  landmarks: Pt[];
  handedness: 'Left' | 'Right' | 'Unknown';
  score: number; // handedness confidence 0..1 (0 if unavailable)
}

const CDN_WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const CDN_BUNDLE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs';
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

interface LandmarkerInstance {
  detectForVideo(video: HTMLVideoElement, timestampMs: number): {
    landmarks: { x: number; y: number; z: number }[][];
    handedness: { categoryName: string; score: number }[][];
  };
  close?: () => void;
}

export class HandLandmarkerService {
  private landmarker: LandmarkerInstance | null = null;
  private lastTimestamp = -1;
  private identities = new HandIdentityTracker();
  state: 'idle' | 'loading' | 'ready' | 'unavailable' = 'idle';
  errorMessage = '';

  async load(): Promise<void> {
    if (this.landmarker) { this.state = 'ready'; return; }
    this.state = 'loading';
    try {
      // Dynamic ESM import from CDN (keeps the main bundle small).
      const mod = (await import(/* @vite-ignore */ CDN_BUNDLE)) as unknown as {
        FilesetResolver: { forVisionTasks: (p: string) => Promise<unknown> };
        HandLandmarker: {
          createFromOptions: (fileset: unknown, opts: unknown) => Promise<LandmarkerInstance>;
        };
      };
      const fileset = await mod.FilesetResolver.forVisionTasks(CDN_WASM);
      const make = async (delegate: string) =>
        mod.HandLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: MODEL_URL, delegate },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.5,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
      try {
        this.landmarker = await make('GPU');
      } catch {
        this.landmarker = await make('CPU');
      }
      this.state = 'ready';
    } catch (e) {
      this.state = 'unavailable';
      this.errorMessage = e instanceof Error ? e.message : 'Hand-tracking library failed to load.';
      throw e;
    }
  }

  /** Detect hands for the current video frame. Returns [] when not ready / no hands. */
  detect(video: HTMLVideoElement): TrackedHand[] {
    if (!this.landmarker || video.readyState < 2) return [];
    const ts = performance.now();
    if (ts <= this.lastTimestamp) return [];
    this.lastTimestamp = ts;
    let result: ReturnType<LandmarkerInstance['detectForVideo']>;
    try {
      result = this.landmarker.detectForVideo(video, ts);
    } catch {
      return [];
    }
    const hands: TrackedHand[] = [];
    const all = result.landmarks ?? [];
    for (let i = 0; i < all.length; i++) {
      const lm = all[i];
      if (!lm || lm.length < 21) continue;
      // Mirror into display space so preview + mapping agree.
      const mirrored = lm.map((p) => ({ x: 1 - p.x, y: p.y }));
      const h = result.handedness?.[i]?.[0];
      const handedRaw = h?.categoryName === 'Left' || h?.categoryName === 'Right' ? h.categoryName : 'Unknown';
      // MediaPipe labels are from the camera's POV; after mirroring, swap so
      // "Right hand" means the user's right hand as they see themselves.
      const handedness = handedRaw === 'Left' ? 'Right' : handedRaw === 'Right' ? 'Left' : 'Unknown';
      hands.push({ landmarks: mirrored, handedness, score: h?.score ?? 0 });
    }
    return this.identities.assign(hands);
  }

  dispose() {
    try { this.landmarker?.close?.(); } catch { /* noop */ }
    this.landmarker = null;
    this.state = 'idle';
    this.lastTimestamp = -1;
  }
}

/** Friendly camera-error messages for each getUserMedia failure mode. */
export function describeCameraError(e: unknown): string {
  if (e instanceof DOMException) {
    switch (e.name) {
      case 'NotAllowedError': return 'Camera permission was denied. Allow camera access in your browser’s site settings, then press “Start camera” again.';
      case 'NotFoundError': case 'OverconstrainedError': return 'No camera was found on this device. Plug in / enable a webcam, or use Mouse / Touch mode below.';
      case 'NotReadableError': return 'Your camera is busy (another app may be using it). Close other camera apps and try again.';
      case 'SecurityError': return 'Camera access is only allowed on secure pages (https) or localhost.';
      default: return `Camera error: ${e.message}`;
    }
  }
  return e instanceof Error ? e.message : 'Could not start the camera.';
}
