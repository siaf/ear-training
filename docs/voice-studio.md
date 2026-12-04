# How the voice studio teaches singing in tune

The voice studio is a room off the ear-training path for people who want to sing on pitch. It is not a course of questions, and not a tab. The learner sings, sees their own voice as a line against the note, and a coach picks what to practise next from what it measured. This file covers the idea, the research behind it, each exercise, how the coach decides, what has not been tested, and what to build next. Read it before changing `src/voice/`.

It is not released. Learners can't see it until `VOICE_STUDIO_RELEASED` in `src/voice/access.ts` is true (see "Releasing it").

## Why it isn't another lesson path

The singing lessons on the ear-training path ask a question and mark it: sing this note, right or wrong. The 3 December 2026 user check found what that does to people who can't yet do it. The learners who quit Match the Pitch were heard fine by the microphone. They were two or three half steps off, and the lesson told them so, again and again, without showing them how to get closer.

Three things are different here.

| Lessons | Voice studio |
|---|---|
| A right-or-wrong mark after the attempt | The voice is drawn as a line while the learner sings, next to a band that is the note |
| The same question for everyone | A band as wide as this learner needs today, on notes inside their own range |
| A miss means "try again" | A miss adds a round that teaches the thing that was missed |
| Progress is lessons finished | Progress is what the voice can do: how close, how clean the start, how steady, compared with their first days |

## What the research says, and what we took from it

**Most people who sing out of tune hear pitch normally.** Pfordresher and Brown (2007) found that 10–15% of their untrained singers were poor-pitch singers, and that these singers were no worse than the others at telling pitches apart. They describe the problem as a "mismapping of pitch onto action": the ear knows the note, and the voice doesn't know how to get there. Their poor singers also sang intervals too small. So more listening questions are the wrong medicine for a learner who is two half steps off. They need practice connecting what they hear to what their voice does.

**Matching with the voice is harder than matching with a slider.** Hutchins and Peretz (2012) had people match a note with a slider and with their voice. People were more accurate with the slider, and 19% of their non-musicians could match with the slider but not with their voice. The studio makes the voice behave like a slider: in an Echo round with help, the learner starts on any note and slides slowly until the line reaches the band. The Siren is the same control, practised on its own.

**Matching a voice is easier than matching an instrument.** The same paper found that many people had trouble copying a note played in a different kind of sound from their own voice. The studio's notes are played in a soft, voice-like tone (`audioEngine.playGuide`), not the piano, and always inside the learner's measured range, so nobody has to move a note by an octave in their head before they sing it.

**Seeing your pitch helps, but only if you are weaned off it.** Welch, Howard and Rush (1989) showed real-time pitch pictures improving children's singing. Later results are mixed, and a picture alone, with no word on how the attempt went, has been found not to help. Motor-learning research explains part of this: feedback that is always there becomes a crutch (Salmoni, Schmidt and Walter 1984; Winstein and Schmidt 1990 found that feedback on half the attempts beat feedback on all of them when learners were tested later). So every round ends with one plain sentence about what happened, and the Eyes closed round takes the line away: the learner sings, says whether they were under, on or over, and only then sees the line. That trains the thing a singer needs on stage, which is knowing where you are with nothing to look at.

**A start and a hold are different skills.** Sliding up into a note, drifting flat while holding it, and wobbling are separate faults with separate fixes. The studio measures each one (see "What gets measured") and practises the weakest.

Sources:

- Pfordresher, P. Q., & Brown, S. (2007). Poor-pitch singing in the absence of "tone deafness". *Music Perception*, 25(2), 95–115.
- Hutchins, S., & Peretz, I. (2012). A frog in your throat or in your ear? Searching for the causes of poor singing. *Journal of Experimental Psychology: General*, 141(1), 76–97.
- Welch, G. F., Howard, D. M., & Rush, C. (1989). Real-time visual feedback in the development of vocal pitch accuracy in singing. *Psychology of Music*, 17(2), 146–157.
- Salmoni, A. W., Schmidt, R. A., & Walter, C. B. (1984). Knowledge of results and motor learning: a review and critical reappraisal. *Psychological Bulletin*, 95(3), 355–386.
- Winstein, C. J., & Schmidt, R. A. (1990). Reduced frequency of knowledge of results enhances motor skill learning. *Journal of Experimental Psychology: Learning, Memory, and Cognition*, 16(4), 677–691.
- Pfordresher, P. Q., & Mantell, J. T. (2014). Singing with yourself: evidence for an inverse modeling account of poor-pitch singing. *Cognitive Psychology*, 70, 31–57. Not used yet; see "What to build next".

These were checked against search results in December 2026, not read in full. Before quoting any of them in public copy (the site, a blog post, an app store listing), read the paper.

## The pitch stage

`src/voice/PitchStage.tsx` is the picture every round shares. Time runs left to right, and pitch runs low to high, with the learner's note names down the side. The note to sing is a band as tall as today's allowance. The voice is a line, drawn as it is sung.

- The band is lavender while it waits, mint once it was sung in tune, coral if it was missed. Mint and coral appear only after the voice has been judged, never as a hint.
- The voice line is dark lavender outside the band and mint inside it. This is feedback on what the learner is doing now, not a cue to an answer: the band already shows where the note is.
- If the voice is above or below the picture, an arrow at the edge shows which way.
- In Eyes closed the stage is covered while the learner sings.

The stage reads its colours from the design tokens, so it follows the app's theme.

## The rounds

A session is a short run of rounds. Each one is built by `createRun` in `src/voice/rounds.ts`, which takes the voice a frame at a time and says what to draw and when the round is over. All of it is plain functions with tests, with no microphone or screen needed.

| Round | The learner | It teaches | It measures |
|---|---|---|---|
| **Echo** | hears a note, sings it back and holds the line in the band for about a second | finding a note | how close they settled, which way they lean |
| **Echo with help** | starts anywhere and slides until the line reaches the band | the feeling of arriving on the note | the same, with a wider band |
| **Eyes closed** | sings the note with the stage covered, then says "under", "on" or "over" | hearing yourself | whether they judged their own note right |
| **Clean start** | hears the note, imagines it, and comes in on it | starting on the note, not sliding up to it | how far off the first instant was |
| **Hold steady** | keeps the line in the band for several seconds | breath and steadiness | wobble, and drift per second |
| **Siren** | follows a moving line on one long "oo" | moving the voice on purpose | the share of the time spent on the line |
| **One jump** | sings two or three notes in turn; the band waits | the size of a jump | each note |
| **Song line** | hears a line of a song, then sings it as a bar crosses the notes | all of it at once, in music | each note, and which jump went wrong |

Rules the rounds keep:

- **Another octave of the note counts,** as in the Match the Pitch lesson. But a note within a sixth of the target is taken where it was sung, so a voice that stayed put while the tune leapt a fifth is told it was a fifth low, not shown as nearly right in another octave (`nearTo` in `src/voice/trace.ts`).
- **The result talks about where the voice ended up.** `analyzeHold` reports the last 1.2 seconds as the settled pitch and the first instant as the start, so a learner who hunted for a note and found it hears "in tune", and one who slid up to it hears that separately.
- **Coming in late is forgiven once per line.** `analyzeNotes` tries one lateness (0, 150 or 300 ms) for a whole song line. It doesn't forgive note by note, which once let a wrong note borrow the right one after it.
- **Very short notes aren't graded** (under 300 ms). A detector can't be fair to them.
- **Nothing is judged from silence.** A round that heard no voice says so and counts as not heard, and no measurement is saved from it.

## What gets measured, and the voice print

`src/voice/profile.ts` keeps one record per learner, in the browser, under `fifths.voice.v1`.

- **Range.** The range finder (`src/voice/RangeFinder.tsx`) asks for a comfortable hum, a slide down and a slide up. It keeps the lowest and highest notes held for at least 300 ms, so a squeak doesn't count. Notes are then picked from the comfortable middle (`comfort`), which leaves off the top and bottom note of a range of nine half steps or more. The first range measured is kept, so the print can show how the range has grown.
- **Measures, by day.** Accuracy (how far from the note, in cents), lean (flat or sharp), start, time to lock on, wobble, drift, following a line, judging yourself, and song notes hit. Each day keeps the median of that day's readings.
- **The allowance ("lane").** The band's half-height, in cents: 100, 80, 65, 50, 40 or 30. A new singer starts at 100, which is a half step either side. Three matches that were already inside the next size down narrow it one size. Three misses in a row widen it. The app says so when it changes.

The home screen (`src/routes/Voice.tsx`) shows this as the **voice print**: six skills (In tune, Clean starts, Steady holds, Hearing yourself, Control, Songs), each with where it is now and, once there are enough days to compare, where it started. It also shows the range and the learner's lean ("a little flat (22¢)"). A skill with fewer than four readings shows as not measured yet, not as a guess.

This is the "ability, not activity" picture that the stats screen lacks.

## Where it lives

The studio is not a tab and not a course. It is a room off the path: a card on the ear-training path screen (`src/voice/VoiceCard.tsx`) opens it at `/voice`, and "your path" at the top goes back. On a wide screen the card is in the right rail under the Today panel. On a phone it is a slim strip pinned under the course switcher, because the path opens scrolled to the next lesson and would hide a card placed with the Today panel. The card says what the studio has for this learner now: "Sing in tune" before their range is measured, today's tune-up and its song after that, and tomorrow's line once today's is sung. Other courses' paths don't show it.

## Free and Pro

`src/voice/plan.ts` holds the split.

| Free | Pro |
|---|---|
| Finding your range, and measuring it again | Every drill in the practice room, whenever you like (Echo is free) |
| The whole daily tune-up, with its help rounds and its line of a song | Every song in the songbook (the first two are free) |
| The voice print, with then and now | |

The reasoning: free is everything needed to get a little better every day, because coming back is what the app most needs from new learners, and the voice print is the proof that it is working. Pro is practising as much as you like. The tune-up is never cut short for a free learner, so it may ask a round kind or a song line that is Pro in the practice room.

A free learner who taps a Pro drill or song is shown the plans (`voice_pro_tapped`). In local dev everything is open while debug mode is on, as Pro lessons are.

## The coach

`src/voice/coach.ts` decides what happens next. It is plain rules, with tests, and no network.

**What to work on (`pickFocus`).** Until the learner settles within 60 cents of a note, the focus is pitch. Being roughly on the note comes before everything else. After that it is whichever skill is furthest from "solid", and a skill that has never been measured counts as fairly needy, so everything gets tried.

**Today's tune-up (`planTuneUp`).** About four minutes, seven rounds:

1. a Siren to warm up,
2. an Echo on the learner's home note (an easy win),
3. three rounds on the focus,
4. one round on something else, so the session isn't one drill,
5. one line of the learner's song.

The song moves on a line each day the line was sung at least half right. The summary says what tomorrow's line is, which is the reason to come back.

**Teaching at the point of failure (`followUp`).** This is the adaptive part the 3 December review asked for.

- A missed Echo is followed by the same note with help: a wider band, and "start anywhere, then slide slowly until your line reaches the band". The note also replays by itself if the learner has been off it for four seconds.
- A Song line with a missed jump is followed by One jump on exactly those two notes ("the jump that slipped in 'how sweet'"), then the line again. The trouble spot is the missed note that came right after a note the learner hit, because that is where the line went wrong; later misses are often just the result.
- Pressing "again" on a round drops the queued help, so help never stacks up.

**The practice room** lets the learner pick any round kind as a short drill (three to five rounds), and the **songbook** lets them sing a whole song line by line.

## The songbook

`src/voice/songs.ts` holds each song as scale steps and beats, with words. A song is moved to the key where it sits best in the learner's range (`fitKey`). A song wider than their range can still be sung, and the songbook marks it "a stretch for your range today".

Rules for adding one:

- **Public domain only,** tune and words. Today: Ode to Joy (on "la"), Twinkle Twinkle, Amazing Grace, Frère Jacques, Auld Lang Syne and Happy Birthday. Happy Birthday's US copyright claim ended with a court settlement in 2016, and its EU copyright is understood to have run out at the end of 2016; confirm both before release, since it is the only one here with a recent history. Check a song's status before adding it, and leave out modern arrangements.
- Keep the span small. Most new singers have about an octave of comfortable notes. The tests hold the first two songs to a sixth and every song to an octave and a second.
- Keep each phrase short enough to sing in one breath. The tests check that every song stays in the major scale and that every phrase has its words.

## Where the code is

| File | What it does |
|---|---|
| `src/voice/trace.ts` | Pitch as a line: smoothing the detector, and measuring a hold, a phrase, a slide and a range |
| `src/voice/rounds.ts` | The rounds (seven kinds; Echo with help is Echo with `assist`): what to draw, when a round ends, the result and its sentence |
| `src/voice/profile.ts` | The learner's record: range, daily measures, allowance, skills |
| `src/voice/coach.ts` | Focus, the daily tune-up, drills, songs and follow-up rounds |
| `src/voice/songs.ts` | The songbook, and fitting a song to a voice |
| `src/voice/PitchStage.tsx` | The canvas picture |
| `src/voice/Session.tsx` | Runs a queue of rounds: plays the note, listens, shows the result, inserts help |
| `src/voice/RangeFinder.tsx` | Measuring the range |
| `src/voice/useMic.ts` | One microphone session for a whole screen, and its trouble states |
| `src/voice/access.ts` | Who can see the studio |
| `src/voice/plan.ts` | What is free and what is Pro |
| `src/voice/VoiceCard.tsx` | The card on the path screen that opens the studio |
| `src/routes/Voice.tsx` | The studio's home, the voice print and the session summary |

The first five have unit tests beside them. `e2e/voice.spec.ts` drives the screens with a made-up voice (`singer` in `e2e/fixtures.ts`, an oscillator the test can tune).

Pitch detection is the app's existing detector (`src/lib/pitchDetect.ts`), unchanged. `createSmoother` in `trace.ts` cleans its output: a three-frame median, and an octave jump that lasts under eight frames is pulled back to the note.

PostHog events: `voice_opened`, `voice_range_started`, `voice_range_found`, `voice_session_started`, `voice_round` (with `mode`, `kind`, `heard`, `passed`, `score`, `cents`, `lane`, `assist` and `taught_next`), `voice_session_completed`, and `voice_pro_tapped` (with `what`: drill or song, and `id`) when a free learner taps something that is Pro.

## What hasn't been tested

Be plain about this with anyone deciding whether to release it.

- **No real voice has sung into it.** Every test uses a pure tone. Real voices have vibrato, breath noise, vocal fry and consonants, and the thresholds (how long a hold counts, how much wobble is "steady", when a slide is over) are first guesses. Expect to tune them after the first ten people try it.
- **No real phone.** The microphone stays open for a whole session while notes play through the speaker. `playGuide` marks the microphone as not listening while a note sounds, as the lessons do, but on an iPhone the `play-and-record` audio mode can make playback quiet or route it to the earpiece. Most of this app's audio bugs have come from Apple devices. Check on an iPhone with and without headphones before anything else.
- **Headless WebKit refuses a made-up microphone,** so the tests where the app hears a voice run in Chromium only. Safari is covered only for the screens around them.
- **The teaching is untested.** The design follows the research above, but nobody has shown that this studio makes people sing better. The voice print's "then and now" is the way to find out: watch whether accuracy falls over a learner's first two weeks.

## Open decisions

- **The free and Pro split** above is a first proposal, built so it can be tried. It is two constants in `src/voice/plan.ts`.
- **Sync.** The voice record is on the device only. A learner who signs in on another device starts again. Syncing means a column or table in Supabase, plus adding it to the account-deletion function and the privacy page.
- **Streak and stats.** A tune-up doesn't count toward the app's streak or session history. It probably should, since it is the daily habit for a singer.
- **Where singers enter.** Today it is the card on the ear-training path. Singers are the largest arriving group, so onboarding could offer "I want to sing in tune" and open the studio first. The singing lessons on the ear-training path could also hand off here after a miss.
- **Reminders.** The daily-nudge emails count lessons. A singer who only does tune-ups looks inactive to them.

## Releasing it

1. Try it on an iPhone and an Android phone, with a real voice, with and without headphones.
2. Confirm the free and Pro split (see "Free and Pro"), and add the studio to every place that describes the plans: the list is "Free and Pro copy" in `AGENTS.md`. None of them mention it today, which is right only while learners can't see it.
3. Set `VOICE_STUDIO_RELEASED = true` in `src/voice/access.ts`. The card then shows on everyone's ear-training path, and `/voice` opens.
4. Update the first test in `e2e/voice.spec.ts`, which checks that learners can't see it.

Until then it is open in local dev and to the owner's signed-in account, like the unreleased courses. One rough edge: the owner reloading on `/voice` is sent to the path before the account is recognised, and has to tap the card again.

## What to build next

Roughly in order of how much they'd help a new singer.

1. **Your own voice as the target.** Pfordresher and Mantell (2014) studied poor singers imitating recordings of themselves. If matching your own voice is easier, the studio could record the learner's best attempt at a note and play that back as the target, then fade to the plain tone. Read the paper first: its result wasn't checked for this doc.
2. **Tune the thresholds on real recordings.** Save a few consenting learners' pitch lines (numbers only, no audio) and replay them through the rounds as tests.
3. **Low and high voice separately.** Many singers are in tune in the middle and flat at the top. Keep accuracy by part of the range and aim practice there.
4. **A drone with headphones.** Holding a note against a steady tone, where being off is heard as a beating sound. This is how choirs tune, and it trains the ear and voice together. It needs headphones, or the microphone hears the drone.
5. **Harmony.** Sing a third above a line. This is where the ear-training path and the studio meet.
6. **More songs,** and letting a learner choose their daily song.
7. **Sharing a voice print,** like the medal and week pictures (see "Sharing" in `AGENTS.md`: nothing personal, never rewarded).
