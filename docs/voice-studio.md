# How the voice studio teaches singing in tune

Fifths teaches singing in tune with one set of tools: the learner sings, sees their own voice as a line against the note, and is told in plain words what happened. The tools are used in two places.

- **In the ear-training path.** The singing lessons draw the voice on the same picture, and six lessons in the Voice section are made of the studio's exercises (see "In the ear-training path").
- **In the voice studio,** a room off the path for people who want to sing on pitch. It is not a course of questions, and not a tab. A coach picks what to practise next from what it measured.

This file covers the idea, the research behind it, each exercise, how the coach decides, how it was tested and tuned, what has not been tested, and what to build next. Read it before changing `src/voice/`.

The studio is not released. Learners can't see it until `VOICE_STUDIO_RELEASED` in `src/voice/access.ts` is true (see "Releasing it"). The lessons in the path are ordinary lessons and are not behind that switch.

## Why it isn't another lesson path

The singing lessons on the ear-training path used to ask a question and mark it: sing this note, right or wrong. The 3 December 2026 user check found what that does to people who can't yet do it. The learners who quit Match the Pitch were heard fine by the microphone. They were two or three half steps off, and the lesson told them so, again and again, without showing them how to get closer.

The studio's answer is in this table. The first row, and the new lessons, now reach the path too.

| Lessons as they were | Voice studio |
|---|---|
| A right-or-wrong mark after the attempt | The voice is drawn as a line while the learner sings, next to a band that is the note |
| The same question for everyone | A band as wide as this learner needs today, on notes inside their own range |
| A miss means "try again" | A miss adds a round that teaches the thing that was missed |
| Progress is lessons finished | Progress is what the voice can do: how close, how clean the start, how steady, compared with their first days |

## What the research says, and what we took from it

**Most people who sing out of tune hear pitch normally.** Pfordresher and Brown (2007) found that 10–15% of their untrained singers were poor-pitch singers, and that these singers were no worse than the others at telling pitches apart. They describe the problem as a "mismapping of pitch onto action": the ear knows the note, and the voice doesn't know how to get there. Their poor singers also sang intervals too small. So more listening questions are the wrong medicine for a learner who is two half steps off. They need practice connecting what they hear to what their voice does.

**Matching with the voice is harder than matching with a slider.** Hutchins and Peretz (2012) had people match a note with a slider and with their voice. People were more accurate with the slider, and 19% of their non-musicians could match with the slider but not with their voice. The studio makes the voice behave like a slider: in an Echo round with help, the learner starts on any note and slides slowly until the line reaches the band. The Siren is the same control, practised on its own.

**Matching a voice is easier than matching an instrument.** The same paper found that many people had trouble copying a note played in a different kind of sound from their own voice. We have not used this yet. The first build played its notes in a synthetic "oo", which sounded poor, so the notes now play on the learner's own instrument (`audioEngine.playGuide`), the sound every lesson uses. A target in the learner's own recorded voice is the first item in "What to build next". What we do keep from the finding: every note is inside the learner's measured range, so nobody has to move a note by an octave in their head before they sing it.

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

`src/voice/PitchStage.tsx` is the picture every round shares, in the studio and in the lessons. It reads like a piano roll. Time runs left to right, and pitch runs low to high, one row per half step, with the rows of sharps a shade darker as black keys are. A strip down the left names the notes. The note to sing is a band as tall as today's allowance, with a fine line through its middle for the exact pitch, and its name stands out in the strip. The voice is a smooth line, drawn as it is sung, and a marker in the strip slides to the note the voice is on.

- The band is lavender while it waits, mint once it was sung in tune, coral if it was missed. Mint and coral appear only after the voice has been judged, never as a hint.
- The voice line is dark lavender outside the band and mint inside it. This is feedback on what the learner is doing now, not a cue to an answer: the band already shows where the note is.
- The line's colour follows the middle of the voice, so vibrato doesn't make it flicker (see "Rules the rounds keep").
- Older sound fades, so the eye stays near now.
- If the voice is above or below the picture, an arrow at the edge shows which way.
- In Eyes closed the stage is covered while the learner sings.
- A band is drawn only for a note the learner has just heard. Find Home, whose note is the answer, shows the voice alone until the note is found.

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
- **In the band, and steady, are judged on the middle of the voice.** A trained voice swings 30 to 80 cents either side of its note, five or six times a second. That is vibrato, not being out of tune. So `createCentre` in `trace.ts` averages the voice over a fifth of a second, and that middle is what must sit in the band and what "wobble" measures. Before this, the bench showed a singer with vibrato failing a note they were dead on.
- **Touching the edge doesn't lose the note.** Once a voice is in the band, its middle may pass the edge by a quarter of the band's width before the hold starts again.
- **The result talks about where the voice ended up.** `analyzeHold` reports the last 1.2 seconds as the settled pitch and the first sixth of a second as the start, so a learner who hunted for a note and found it hears "in tune", and one who slid up to it hears that separately. The start used to be the first third of a second, which let a scoop from a tone and a half under pass as a clean start.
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

## In the ear-training path

The studio's tools are part of the ear-training lessons, not only a room to visit.

**The singing lessons that were already there** draw the voice on the pitch stage in place of the old coloured blob and meter: Match the Pitch and Find Home (`src/components/SingPrompt.tsx`), and the eleven pattern lessons from Step Up to the scales (`SingSequence.tsx`), which used to show learners a table of raw readings. Their grading is the same, except that a held note is now judged on the middle of the voice, as in the studio.

**Six lessons are made of studio rounds.** Each question is one round, played on the lesson screen by the studio's own round player (`<Session embedded>`), and passing the round is a right answer. What the round says about the note is the lesson's result line, and it waits for "next" so it can be read.

| Lesson | Round | Where in the path | Why there |
|---|---|---|---|
| **Siren** | Siren, three shapes | first in the Voice section, before Match the Pitch | steering the voice with no right note to miss: an easy first win for someone who has never sung into an app |
| **Hold It Steady** | Hold steady, 5 seconds | after Match the Pitch | finding a note, then keeping it |
| **Clean Start** | Clean start | after Find Home | starting on a note, once notes can be found |
| **Sing Ode to Joy** | Song line, four lines | after Step Up and Step Down | a tune made only of the steps just sung |
| **Eyes Closed** | Eyes closed | after Sing Ode to Joy | judging yourself, once there is something to judge |
| **Sing Twinkle, Twinkle** | Song line, six lines | after Skip a Fifth | the fifth just sung, inside a tune |

They are free, and they are ordinary lessons: ids `voice_siren`, `voice_hold_steady`, `voice_clean_start`, `voice_song_ode`, `voice_eyes_closed` and `voice_song_twinkle`, with `acousticKind: 'voice_round'` and a `voiceRound` saying which round. `src/voice/lessonRounds.ts` builds each question's round: on the learner's own note first, moving out from it, in the studio's measured range when there is one and otherwise a few notes around the hum from the voice check. The usual rules for lesson ids and teaching order apply (see "Changing the curriculum" in `AGENTS.md`).

**Lessons feed the voice print.** A round sung in a lesson, and every Match the Pitch answer, is recorded in the same voice record the studio shows, so a learner who has only done lessons finds their print already started.

Two things to know before merging: these lessons and the new picture are **not** behind the studio's release switch, and adding Siren before Match the Pitch means "Continue" offers it to every learner who hasn't done it, including those further along.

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
| `src/lib/voicePitch.ts` | The pitch detector, made for voices through small microphones |
| `src/voice/trace.ts` | Pitch as a line: smoothing the detector, the middle of the voice, and measuring a hold, a phrase, a slide and a range |
| `src/voice/rounds.ts` | The rounds (seven kinds; Echo with help is Echo with `assist`): what to draw, when a round ends, the result and its sentence |
| `src/voice/profile.ts` | The learner's record: range, daily measures, allowance, skills |
| `src/voice/coach.ts` | Focus, the daily tune-up, drills, songs and follow-up rounds |
| `src/voice/songs.ts` | The songbook, and fitting a song to a voice |
| `src/voice/PitchStage.tsx` | The canvas picture |
| `src/voice/Session.tsx` | Runs a queue of rounds: plays the note, listens, shows the result, inserts help. `embedded` runs one round inside a lesson |
| `src/voice/lessonRounds.ts` | The round each question of a path lesson asks |
| `src/voice/sim/` | Made-up singers, for the bench and the tests (see "How it was tested and tuned") |
| `src/voice/RangeFinder.tsx` | Measuring the range |
| `src/voice/useMic.ts` | One microphone session for a whole screen, and its trouble states |
| `src/voice/access.ts` | Who can see the studio |
| `src/voice/plan.ts` | What is free and what is Pro |
| `src/voice/VoiceCard.tsx` | The card on the path screen that opens the studio |
| `src/routes/Voice.tsx` | The studio's home, the voice print and the session summary |

The plain-logic files have unit tests beside them. `e2e/voice.spec.ts` drives the studio's screens, and `e2e/voice-lessons.spec.ts` the lessons, with a made-up voice (`singer` in `e2e/fixtures.ts`, an oscillator the test can tune).

`src/lib/pitchDetect.ts` opens the microphone and hands each frame to the detector. `createSmoother` in `trace.ts` cleans its output: a three-frame median, and an octave jump that lasts under eight frames is pulled back to the note.

PostHog events: `voice_opened`, `voice_range_started`, `voice_range_found`, `voice_session_started`, `voice_round` (with `mode`, `kind`, `heard`, `passed`, `score`, `cents`, `lane`, `assist` and `taught_next`; `mode` is `lesson` for a round in a path lesson), `voice_session_completed`, and `voice_pro_tapped` (with `what`: drill or song, and `id`) when a free learner taps something that is Pro.

## How it was tested and tuned

Nobody can sing into a test run, so the tests sing for themselves, at three levels.

**Made-up singers** (`src/voice/sim/synth.ts`). A singer here is built the way a voice is: a buzz at the sung pitch whose overtones fall away, shaped by the mouth's resonances for a vowel, with what makes a real voice hard to follow: vibrato, a pitch that wanders, breath noise, a consonant before the note, a scoop up into it, a creaky start. There are eleven, from a steady "ah" to a breathy quiet voice, a wide slow vibrato, a woman and a child. Their sound goes through a made-up microphone (a studio mic, a phone that loses the low end, a noisy laptop) and then through the app's own detector, smoother and rounds, one animation frame at a time (`sim/listen.ts`, `sim/play.ts`).

**The bench** (`npx vite-node scripts/voice-bench.ts`, about two minutes) prints, for every singer and microphone, how much of the singing was heard, how much was heard wrong, and whether each round judged it as it should: an in-tune note passing, an out-of-tune one missing, a scoop caught, a sinking note named. `src/voice/sim/sim.test.ts` holds the numbers it settled on in the unit tests, so a change that breaks them fails `npm test`.

**Recordings** (`npx vite-node scripts/voice-wav.ts clip.wav`). The same detector on a WAV file, for real voices. It was run on the Mac's built-in voices speaking on set pitches. To try your own voice: record yourself in any app, convert with `ffmpeg -i in.m4a -ac 1 out.wav`, and run it. `DET=old` compares the detector the app had before.

What the bench changed:

- **A new pitch detector** (`src/lib/voicePitch.ts`). The first one (pitchfinder's YIN with an AMDF fallback) looked at half of each window, could not hear below about 94 Hz at 48 kHz, and took ten times longer on frames where it found nothing, which stalls the drawing on a phone. The new one hears from C2 to C6, picks the shortest period that fits nearly as well as the best (which keeps it on the right octave), stays near the pitch it just heard, and costs the same on every frame. It serves every singing lesson, not only the studio.

| Held notes, all eleven singers | First detector | New detector |
|---|---|---|
| Studio mic: singing heard | 90.8% | 100.0% |
| Phone mic: singing heard | 74.1% | 95.2% |
| Laptop mic: singing heard | 79.5% | 97.3% |
| Heard wrong (more than 50 cents out), worst mic | 0.4% | 0.6% |
| A pitch "heard" in the gaps between notes | 0% | 0% |

  The first detector heard 27% of the wavering beginner's notes through the phone and laptop mics, and none of the breathy quiet singer's. On seven clips of the Mac's voices run through both, the first detector lost between 2% and 33% of the voiced sound and slipped an octave twelve times on one clip; the new one lost at most 5% and slipped once on that clip.

- **Vibrato no longer fails a note or counts as unsteady.** Rounds judge the middle of the voice (see "Rules the rounds keep"). Before, through the phone mic, two of the eleven singers failed Echo on a note they were dead on and four on a note 20 cents off, well inside the band; and a vibrato singer's hold read as shaking by 55 cents. Now all eleven pass every note inside the band and miss every note outside it, on both small mics, and wobble reads 3 to 17 cents.
- **A scoop no longer passes as a clean start.** Seven of eleven singers who started 150 cents under and slid up were told "clean start". With the start measured on the first sixth of a second, one of eleven is, on the phone mic.
- **The notes play on the learner's instrument,** with clicks to count a song in, in place of a synthetic tone.

## What hasn't been tested

Be plain about this with anyone deciding whether to release it.

- **No person has sung into it.** The made-up singers are a model of a voice, and the Mac's voices are speech. They found real faults, but a model only has the difficulties someone thought to give it. The thresholds that the bench could not settle (how much wobble is "steady", when a slide is over, the range finder's pauses) are still first guesses. Record a few real singers, run them through `scripts/voice-wav.ts`, and expect to tune again.
- **Very low, creaky voices.** On the Mac's lowest voice (70 to 80 Hz, close to the bottom of the detector's range) most frames were not heard. A bass singing at the bottom of his range may see gaps in his line.
- **A steady hum loud enough to pass for a voice** (a fridge, a fan's motor) is heard as a note: it repeats, as a voice does. The browser's noise suppression, which the app asks for, is what removes it; that is not tested here.
- **No real phone.** The microphone stays open for a whole session while notes play through the speaker. `playGuide` keeps the microphone shut until the instrument has rung out, as the lessons do, but on an iPhone the `play-and-record` audio mode can make playback quiet or route it to the earpiece. Most of this app's audio bugs have come from Apple devices. Check on an iPhone with and without headphones before anything else.
- **The new sound hasn't been heard by the tests either.** They count notes started; only a person can say it sounds right.
- **Headless WebKit refuses a made-up microphone,** so the browser tests where the app hears a voice run in Chromium only. Safari is covered only for the screens around them.
- **The teaching is untested.** The design follows the research above, but nobody has shown that it makes people sing better. The voice print's "then and now" is the way to find out: watch whether accuracy falls over a learner's first two weeks.

## Open decisions

- **The free and Pro split** above is a first proposal, built so it can be tried. It is two constants in `src/voice/plan.ts`.
- **Sync.** The voice record is on the device only. A learner who signs in on another device starts again. Syncing means a column or table in Supabase, plus adding it to the account-deletion function and the privacy page.
- **Streak and stats.** A tune-up doesn't count toward the app's streak or session history. It probably should, since it is the daily habit for a singer.
- **Where singers enter.** Today it is the card on the ear-training path, and the Siren as the first singing lesson. Singers are the largest arriving group, so onboarding could offer "I want to sing in tune" and open the studio first.
- **Help after a miss, in lessons.** The studio adds a round of help after a missed note. Lessons count their own questions, so a path lesson doesn't yet: a missed Match the Pitch replays the note and says which way to slide, as before, but there is no "try it with help" round. That is the next thing to bring across.
- **Reminders.** The daily-nudge emails count lessons. A singer who only does tune-ups looks inactive to them.

## Releasing it

1. Try it on an iPhone and an Android phone, with a real voice, with and without headphones. This applies to the path lessons too, which go live with a merge, not with the switch below.
2. Confirm the free and Pro split (see "Free and Pro"), and add the studio to every place that describes the plans: the list is "Free and Pro copy" in `AGENTS.md`. None of them mention it today, which is right only while learners can't see it.
3. Set `VOICE_STUDIO_RELEASED = true` in `src/voice/access.ts`. The card then shows on everyone's ear-training path, and `/voice` opens.
4. Update the first test in `e2e/voice.spec.ts`, which checks that learners can't see it.

Until then it is open in local dev and to the owner's signed-in account, like the unreleased courses. One rough edge: the owner reloading on `/voice` is sent to the path before the account is recognised, and has to tap the card again.

## What to build next

Roughly in order of how much they'd help a new singer.

1. **Your own voice as the target.** Pfordresher and Mantell (2014) studied poor singers imitating recordings of themselves. If matching your own voice is easier, the studio could record the learner's best attempt at a note and play that back as the target, then fade to the plain tone. Read the paper first: its result wasn't checked for this doc.
2. **Tune on real recordings.** The bench is ready for them (`scripts/voice-wav.ts`). Save a few consenting learners' pitch lines (numbers only, no audio) and replay them through the rounds as tests.
3. **Low and high voice separately.** Many singers are in tune in the middle and flat at the top. Keep accuracy by part of the range and aim practice there.
4. **A drone with headphones.** Holding a note against a steady tone, where being off is heard as a beating sound. This is how choirs tune, and it trains the ear and voice together. It needs headphones, or the microphone hears the drone.
5. **Harmony.** Sing a third above a line. This is where the ear-training path and the studio meet.
6. **More songs,** and letting a learner choose their daily song.
7. **Sharing a voice print,** like the medal and week pictures (see "Sharing" in `AGENTS.md`: nothing personal, never rewarded).
