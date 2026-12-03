import { useEffect, useRef, useState } from 'react';
import { audioEngine } from '../audioEngine';
import { classifyMicError, reportMicProblem, type MicProblem } from '../lib/micDiagnostics';

export interface MicFrame {
  /** performance.now() when the frame was heard. */
  t: number;
  /** null for silence, and while the app's own sound keeps the mic shut. */
  hz: number | null;
  rms: number;
}

export type MicStatus = 'off' | 'permission' | 'listening' | 'trouble';

/**
 * One microphone session for a whole studio screen: opened once while `enabled`, kept open
 * across rounds (asking again for every question is where learners used to be lost), and
 * released when the screen goes. `onFrame` is called about 60 times a second.
 */
export function useMic(enabled: boolean, onFrame: (f: MicFrame) => void, where: string) {
  const [status, setStatus] = useState<MicStatus>('off');
  const [problem, setProblem] = useState<MicProblem>('unknown');
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const frameRef = useRef(onFrame);
  frameRef.current = onFrame;

  useEffect(() => {
    if (!enabled) { setStatus('off'); return; }
    let cancelled = false;
    let handle: { stop: () => void } | null = null;
    setStatus('permission');
    const trouble = (kind: MicProblem, err?: unknown) => {
      if (cancelled) return;
      setProblem(kind);
      setError(err ?? null);
      setStatus('trouble');
      reportMicProblem(kind, err, where);
    };
    audioEngine
      .startListening(
        (s) => { if (!cancelled) frameRef.current({ t: performance.now(), hz: s.hz, rms: s.rms }); },
        () => trouble('silent'),
      )
      .then((h) => {
        if (cancelled) { h.stop(); return; }
        handle = h;
        setStatus('listening');
      })
      .catch((err: unknown) => trouble(classifyMicError(err), err));
    return () => {
      cancelled = true;
      handle?.stop();
    };
  }, [enabled, attempt, where]);

  return { status, problem, error, retry: () => setAttempt((n) => n + 1) };
}
