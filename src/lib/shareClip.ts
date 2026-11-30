// Records a short video of a share picture's scene (achievementScene in shareCards.ts),
// for sharing a medal as a clip next to the still picture. Drawn frame by frame on a
// canvas and recorded with MediaRecorder: MP4 where the browser can (Safari, recent
// Chrome), since X and most apps take MP4; WebM otherwise. Browsers that can't record
// don't offer the clip at all.
import { CARD_HEIGHT, CARD_WIDTH } from './shareCards';

export interface ClipFormat {
  /** What MediaRecorder is asked for, codecs and all. */
  mime: string;
  ext: 'mp4' | 'webm';
}

const CANDIDATES: ClipFormat[] = [
  { mime: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
  { mime: 'video/mp4;codecs=avc1', ext: 'mp4' },
  { mime: 'video/mp4', ext: 'mp4' },
  { mime: 'video/webm;codecs=vp9', ext: 'webm' },
  { mime: 'video/webm;codecs=vp8', ext: 'webm' },
  { mime: 'video/webm', ext: 'webm' },
];

/** The best format this browser can record a canvas in, or null when it can't. */
export function clipFormat(): ClipFormat | null {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') return null;
  if (typeof HTMLCanvasElement.prototype.captureStream !== 'function') return null;
  const isSupported = MediaRecorder.isTypeSupported?.bind(MediaRecorder);
  if (!isSupported) return null;
  return CANDIDATES.find((f) => isSupported(f.mime)) ?? null;
}

const FPS = 30;
// About 1.5 Mbit/s: a 3.6-second clip comes out near 0.7 MB, small enough to share anywhere.
const BITRATE = 1_500_000;

/**
 * Plays the scene from 0 to `seconds` in real time onto a canvas and records it.
 * Takes about `seconds` to run. Rejects when the browser can't record.
 */
export function recordClip(draw: (ctx: CanvasRenderingContext2D, t: number) => void, seconds: number): Promise<Blob> {
  const format = clipFormat();
  if (!format) return Promise.reject(new Error('This browser cannot record a clip'));
  const c = document.createElement('canvas');
  c.width = CARD_WIDTH;
  c.height = CARD_HEIGHT;
  const ctx = c.getContext('2d')!;
  draw(ctx, 0);
  const stream = c.captureStream(FPS);
  const recorder = new MediaRecorder(stream, { mimeType: format.mime, videoBitsPerSecond: BITRATE });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };

  return new Promise((resolve, reject) => {
    let timer = 0;
    recorder.onerror = (e) => { clearInterval(timer); reject((e as unknown as { error?: Error }).error ?? new Error('Recording failed')); };
    recorder.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      const blob = new Blob(chunks, { type: format.mime.split(';')[0] });
      if (blob.size) resolve(blob);
      else reject(new Error('The clip came out empty'));
    };
    recorder.start(250);
    const start = performance.now();
    // A timer rather than animation frames, so a frame is drawn on time even when the
    // browser slows animation down.
    timer = window.setInterval(() => {
      const t = (performance.now() - start) / 1000;
      draw(ctx, Math.min(t, seconds));
      if (t >= seconds + 0.15) {
        clearInterval(timer);
        recorder.stop();
      }
    }, 1000 / FPS);
  });
}
