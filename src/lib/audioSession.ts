import { platform } from './native';

/**
 * Safari's audio session (iOS 16.4+, `navigator.audioSession`). By default a web page's
 * audio is "ambient", which the iPhone's silent switch mutes: lessons play, nothing is
 * heard, and the learner leaves. In late November 2026 most people who quit the first
 * lesson did so on iPhone Safari, 5–30 seconds in, without answering a single question.
 *
 * So the app asks for "playback", as a music app does, and "play-and-record" only while
 * the microphone listens (Safari wants it for capture, and can leave it there afterwards,
 * so it's put back). The native iOS app sets its own session in AppDelegate.swift, so this
 * only runs on the web.
 *
 * Sources: https://www.w3.org/TR/audio-session/ and WebKit bug 237322.
 */
export type AudioSessionType = 'playback' | 'play-and-record';

interface AudioSessionLike { type: string }

function session(): AudioSessionLike | null {
  if (platform() !== 'web' || typeof navigator === 'undefined') return null;
  const s = (navigator as unknown as { audioSession?: AudioSessionLike }).audioSession;
  return s && typeof s === 'object' && 'type' in s ? s : null;
}

let listeners = 0;

function apply(type: AudioSessionType): void {
  const s = session();
  if (!s) return;
  try {
    if (s.type !== type) s.type = type;
  } catch {
    /* Older WebKit can refuse a type; the default still plays when the switch is off. */
  }
}

/** Before any sound: play through the silent switch, unless the microphone is listening. */
export function audioSessionForPlayback(): void {
  if (listeners === 0) apply('playback');
}

/** Around a microphone session: call when it starts; call the returned function when it stops. */
export function audioSessionForListening(): () => void {
  listeners += 1;
  apply('play-and-record');
  let done = false;
  return () => {
    if (done) return;
    done = true;
    listeners = Math.max(0, listeners - 1);
    if (listeners === 0) apply('playback');
  };
}
