import { useMemo } from 'react';
import { Check, ChevronRight, Mic } from 'lucide-react';
import { todayCopy } from './coach';
import { loadProfile, singingStreak, tunedUpToday } from './profile';
import { getSong, phraseLine, SONGS } from './songs';

/**
 * The way into the voice studio, on the path screen beside the "today" panel. It says what
 * the studio has for this learner now: finding their voice, today's tune-up, or tomorrow's
 * line once today's is sung.
 */
export default function VoiceCard({ mobile, onOpen }: { mobile: boolean; onOpen: () => void }) {
  const copy = useMemo(() => {
    const profile = loadProfile();
    const now = Date.now();
    if (!profile.range) {
      return {
        state: 'new',
        eyebrow: 'your voice',
        title: 'Sing in tune',
        text: 'See your voice as a line, and learn to steer it onto the note.',
        done: false,
      };
    }
    const song = getSong(profile.song.id) ?? SONGS[0];
    const line = phraseLine(song, Math.min(profile.song.phrase, song.phrases.length - 1));
    if (tunedUpToday(profile, now)) {
      const streak = singingStreak(profile, now);
      return {
        state: 'done',
        eyebrow: streak >= 2 ? `your voice · ${streak} days in a row` : 'your voice',
        title: 'Tuned up today',
        text: `Tomorrow: “${line}” from ${song.title}.`,
        done: true,
      };
    }
    const today = todayCopy(profile);
    return {
      state: 'tuneup',
      eyebrow: 'your voice · today',
      title: today.title,
      text: `About 4 minutes, then a line of ${song.title}.`,
      done: false,
    };
  }, []);

  return (
    <button
      data-voice-entry={copy.state}
      onClick={onOpen}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        width: '100%',
        padding: mobile ? '12px 14px' : '16px 16px',
        borderRadius: 'var(--r-lg)',
        background: 'var(--lav-soft)',
        border: '2px solid var(--ink-1)',
        boxShadow: '0 4px 0 var(--lav-ink), 0 8px 20px rgba(42,29,58,0.1)',
        cursor: 'pointer',
        textAlign: 'left',
        color: 'var(--ink-1)',
        font: 'inherit',
      }}
    >
      <span
        aria-hidden
        style={{
          width: mobile ? 38 : 42,
          height: mobile ? 38 : 42,
          borderRadius: '50%',
          background: 'var(--lav)',
          color: 'var(--lav-ink)',
          border: '1.5px solid var(--ink-1)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        {copy.done ? <Check size={18} strokeWidth={2.8} /> : <Mic size={18} strokeWidth={2.4} />}
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 10, color: 'var(--lav-ink)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1.4 }}>
          {copy.eyebrow}
        </span>
        <span style={{ display: 'block', fontFamily: 'var(--disp)', fontStyle: 'italic', fontWeight: 600, fontSize: 18, lineHeight: 1.15, marginTop: 2 }}>
          {copy.title}
        </span>
        <span style={{ display: 'block', fontSize: 12, color: 'var(--ink-2)', lineHeight: 1.4, marginTop: 3 }}>
          {copy.text}
        </span>
      </span>
      <ChevronRight aria-hidden size={18} color="var(--ink-3)" style={{ flexShrink: 0 }} />
    </button>
  );
}
