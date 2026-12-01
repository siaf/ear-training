import { useEffect, useState } from 'react';
import { CURRICULUM, isProLesson } from '../curriculum';
import { micDenial, micHelpText, unblockSteps, type Denial, type MicProblem } from '../lib/micDiagnostics';
import { platform } from '../lib/native';
import { phCapture } from '../lib/posthog';

interface Props {
  problem: MicProblem;
  /** The error the browser gave, to tell a "no" it will forget from a lasting block. */
  error?: unknown;
  /** The lesson to come back to after reloading the page. */
  levelId?: string;
  onRetry: () => void;
}

/**
 * Where to send a learner to be asked for the mic again: this lesson, on a fresh page
 * (`?start=`, which only opens free lessons; a Pro lesson reloads where it is).
 */
export function askAgainUrl(levelId: string | undefined): string | null {
  const level = levelId ? CURRICULUM.find((l) => l.id === levelId) : undefined;
  if (!level || isProLesson(level)) return null;
  const base = import.meta.env.BASE_URL.endsWith('/') ? import.meta.env.BASE_URL : `${import.meta.env.BASE_URL}/`;
  return `${base}?start=${encodeURIComponent(level.id)}`;
}

const button = {
  padding: '8px 16px',
  borderRadius: 999,
  background: 'var(--ink-1)',
  color: 'var(--page)',
  border: 'none',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
} as const;

// Shown in place of the singing UI's status when the mic can't be used: device-specific
// steps to fix it, and a way to try again that can actually work.
export default function MicTrouble({ problem, error, levelId, onRetry }: Props) {
  // In the native apps, "try again" asks the OS, which follows the Settings app at once.
  // In a browser, a refused mic stays refused until the page reloads, so reload instead.
  const web = platform() === 'web';
  const reloads = web && problem === 'denied';
  const [denial, setDenial] = useState<Denial | null>(null);

  useEffect(() => {
    if (!reloads) return;
    let live = true;
    void micDenial(error).then((d) => { if (live) setDenial(d); });
    return () => { live = false; };
  }, [reloads, error]);

  if (!reloads) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, maxWidth: 320 }}>
        <div style={{ fontSize: 12, color: 'var(--coral-ink)', textAlign: 'center', lineHeight: 1.45 }}>
          {micHelpText(problem)}
        </div>
        <button onClick={onRetry} style={button}>try again</button>
      </div>
    );
  }

  const askAgain = () => {
    phCapture('mic_ask_again', { level_id: levelId ?? null, denial });
    const url = askAgainUrl(levelId);
    if (url) window.location.assign(url);
    else window.location.reload();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, maxWidth: 340 }}>
      <div style={{ fontSize: 13, color: 'var(--ink-1)', textAlign: 'center', lineHeight: 1.45, fontWeight: 600 }}>
        {denial === 'blocked' ? 'Your browser has blocked the microphone for this site.' : 'The microphone wasn’t allowed.'}
      </div>
      <div style={{ fontSize: 12, color: 'var(--coral-ink)', textAlign: 'center', lineHeight: 1.45 }}>
        {denial === 'blocked'
          ? `${unblockSteps()} Then tap below.`
          : denial === 'ask-again'
          ? 'Tap below, and choose Allow when your browser asks.'
          : `Tap below, and choose Allow when your browser asks. If it doesn’t ask: ${unblockSteps()}`}
      </div>
      <button onClick={askAgain} style={button}>
        {denial === 'blocked' ? 'I’ve allowed it' : 'ask again'}
      </button>
    </div>
  );
}
