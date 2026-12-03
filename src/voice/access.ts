import { useSyncExternalStore } from 'react';

/**
 * The voice studio is still being tried out. Until this is true it is open only where
 * unreleased courses are: in local dev and to the owner's signed-in account (App.tsx tells
 * us which, with setVoicePreview). Learners see no tab and can't open /voice.
 */
export const VOICE_STUDIO_RELEASED = false;

let preview = false;
const listeners = new Set<() => void>();

export function setVoicePreview(on: boolean): void {
  if (preview === on) return;
  preview = on;
  listeners.forEach((fn) => fn());
}

export function isVoiceOpen(): boolean {
  return VOICE_STUDIO_RELEASED || preview;
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** For the tab bar and sidebar: whether to offer the studio. */
export function useVoiceOpen(): boolean {
  return useSyncExternalStore(subscribe, isVoiceOpen);
}
