import { useMemo } from 'react';
import { Check, ChevronRight, Mic } from 'lucide-react';
import { todayCopy } from './coach';
import { loadProfile, singingStreak, tunedUpToday } from './profile';
import { getSong, phraseLine, SONGS } from './songs';

/**
 * The way into the voice studio, on the path screen. It says what the studio has for this
 * learner now: finding their voice, today's tune-up, or tomorrow's line once today's is sung.
 *
 * On a wide screen it is a card in the right rail, under the "today" panel. On a phone the
 * path opens scrolled to the next lesson, which would hide a card up there, so it is a slim
 * strip pinned under the course switcher instead.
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
        text: mobile ? 'See your voice as a line, and steer it.' : 'See your voice as a line, and learn to steer it onto the note.',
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
  }, [mobile]);

  const size = mobile ? 32 : 42;
  const icon = (
    <span
      aria-hidden
      style={{
        width: size,
        height: size,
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
      {copy.done ? <Check size={mobile ? 15 : 18} strokeWidth={2.8} /> : <Mic size={mobile ? 15 : 18} strokeWidth={2.4} />}
    </span>
  );
  const eyebrow = (
    <span style={{ display: 'block', fontSize: 10, color: 'var(--lav-ink)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1.4 }}>
      {copy.eyebrow}
    </span>
  );
  const chevron = <ChevronRight aria-hidden size={18} color="var(--ink-3)" style={{ flexShrink: 0 }} />;

  if (mobile) {
    const oneLine = { display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } as const;
    return (
      <button
        data-voice-entry={copy.state}
        onClick={onOpen}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          width: '100%',
          padding: '8px 18px',
          background: 'var(--lav-soft)',
          border: 'none',
          borderBottom: '1px solid var(--hairline)',
          cursor: 'pointer',
          textAlign: 'left',
          color: 'var(--ink-1)',
          font: 'inherit',
        }}
      >
        {icon}
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={oneLine}>
            <span style={{ fontFamily: 'var(--disp)', fontStyle: 'italic', fontWeight: 600, fontSize: 15 }}>{copy.title}</span>
            <span style={{ fontSize: 10, color: 'var(--lav-ink)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1.2, marginLeft: 8 }}>
              {copy.eyebrow}
            </span>
          </span>
          <span style={{ ...oneLine, fontSize: 12, color: 'var(--ink-2)', marginTop: 1 }}>{copy.text}</span>
        </span>
        {chevron}
      </button>
    );
  }

  return (
    <button
      data-voice-entry={copy.state}
      onClick={onOpen}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        width: '100%',
        padding: '16px 16px',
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
      {icon}
      <span style={{ flex: 1, minWidth: 0 }}>
        {eyebrow}
        <span style={{ display: 'block', fontFamily: 'var(--disp)', fontStyle: 'italic', fontWeight: 600, fontSize: 18, lineHeight: 1.15, marginTop: 2 }}>
          {copy.title}
        </span>
        <span style={{ display: 'block', fontSize: 12, color: 'var(--ink-2)', lineHeight: 1.4, marginTop: 3 }}>
          {copy.text}
        </span>
      </span>
      {chevron}
    </button>
  );
}
