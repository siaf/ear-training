# Working on Fifths

How to build, test and deploy this repo. For coding agents and people. `CLAUDE.md` points here, so keep this the one copy. If you change a command, change it here too.

## What's here

| Part | Where | Live at | Cloudflare Pages project |
|---|---|---|---|
| React app (ear-training lessons) | `src/` | app.fifths.io | `fifths-app` |
| Marketing site, blog, free tools | `site/`, `content/blog/`, `functions/` | fifths.io | `fifths-marketing` |
| iOS and Android (Capacitor wrappers of the app) | `ios/`, `android/` | App Store, Google Play | n/a |

The two sites deploy separately. A change in `src/` needs an app deploy, and a change in `site/` or `content/` needs a site deploy.

## Setup

```bash
npm install
npx playwright install chromium webkit   # once, for the browser tests
```

Secrets and service keys live in `.env.local`, which is not committed. `.env.example` lists the names. Browser tests need `python3` too.

## Run it locally

```bash
npm run dev                                  # app, served under /ear-training/
WEB_APP_BUILD=1 npm run dev                  # app at /, the same as production
python3 -m http.server 5181 --directory site # marketing site and tools
```

`npm run dev` uses the keys in `.env.local`, so it talks to the real Supabase, PostHog and Sentry.

`.env.local` holds the sandbox RevenueCat key (`rcb_sb_…`) and `.env.production.local` the production one, which only builds read. While the key in use is the sandbox one, the app keeps checkout closed and shows "Pro opens soon". To test a purchase against the sandbox, run `VITE_SANDBOX_CHECKOUT=open npm run dev` and pay with Stripe's test card 4242 4242 4242 4242. Only local dev honours the switch; a build never does.

## Build

| Command | Builds |
|---|---|
| `npm run build:web` | The app for app.fifths.io, into `dist/`. Use this one for deploys. |
| `npm run build` | The app under `/ear-training/`, as `npm run dev` serves it. Not for app.fifths.io. |
| `npm run build:mobile` | The app for Capacitor. `npm run cap:sync` then copies it into the native projects. |
| `npm run build:tools` | Every free tool's bundle, from `_src/` into a `.js` file next to its page. The bundles are committed. |
| `npm run build:mascots` | The mascot PNGs in `public/brand/mascots/` (share pictures, lesson preview pictures, the brand page) from the drawings in `src/mascots/`. Run it after changing a mascot, then `npm run build:lessons` before the next site deploy so the preview pictures follow. Needs Playwright's Chromium. |
| `npm run build:lessons` | A public page per ear-training lesson (`site/lessons/<slug>/`, with its preview picture), the `/lessons/` index and `site/llms.txt`, from the curriculum. Needs Playwright's Chromium for the pictures. |
| `npm run build:blog` | Blog pages and `site/sitemap.xml` (including the lesson pages), from `content/blog/`. |
| `npm run build:site-mascots` | fifths.io's animated mascots in `site/mascots/` (each mascot's data, the shared animations, and the plain-JS runtime from `site/mascots/_src/mascot.js`), from `src/mascots/`. The output is committed, like the tool bundles; run it after changing a mascot (`src/mascots/siteMascots.test.ts` fails until you do). |
| `npm run predeploy:site` | Brand files, site mascots, lesson pages, blog and all tools. Run before every site deploy. |

Edit a tool's `_src/` or shared code, never its built `.js`, and run `npm run build:tools` afterwards. The browser tests run the built bundles.

The tools use React, ReactDOM and Tone as page globals, served from fifths.io itself (`site/vendor/`, versioned file names, cached for a year), not from a CDN: a visitor whose browser blocked unpkg got a blank tool (FIFTHS-WEB-25). To upgrade one, add the new file under a new name and point the pages at it.

Adding a tool or page: add its `build:tool:*` script to `build:tools`, add it to `STATIC_PAGES` in `scripts/build-blog.mjs`, and add it to `TOOLS` in `e2e/tools.spec.ts`.

## Test

```bash
npm test             # unit tests (Vitest), about 2 seconds
npm run test:e2e     # browser tests (Playwright), about 90 seconds
npx tsc --noEmit     # type check of src/
```

Run all three before deploying. Nothing runs them for you: there's no CI for tests and deploys are manual.

**Unit tests** sit next to the code as `src/**/*.test.ts` and cover lesson logic such as grading, mastery, streaks and scheduling.

**Browser tests** are in `e2e/` and run on Chromium, WebKit (Safari's engine) and an emulated iPhone:

| File | Covers |
|---|---|
| `audio.spec.ts` | The real audio engine: sound while samples download, failed downloads, samples taking over, replaying rhythms, and a cut leaving the speakers silent (a level meter on the output), on a synth and on samples |
| `lesson.spec.ts` | Onboarding, deep links, a full 12-question lesson with no samples available, Replay during a rhythm, tapping a rhythm back as a learner would (a steady 0–150 ms behind each sound must pass), the same-or-different rhythm lessons (easy differences, then moved hits) with their steady click and Replay, asking Safari to play through the iPhone's silent switch (`src/lib/audioSession.ts`), and the "Can't hear anything?" hint when the first question of a learner's first lesson goes unanswered (and never for someone who has finished one) |
| `fresh.spec.ts` | Old copies of the app (home-screen web apps keep running for days) reloading into the live build when a code file has gone, once, and never mid-lesson (`src/lib/freshVersion.ts`) |
| `screens.spec.ts` | Path, stats, settings, paywall, Pro lessons staying locked |
| `billing.spec.ts` | RevenueCat hearing only about signed-in accounts that Supabase's server confirms (nothing for visitors, no anonymous IDs), and recovering after a failed load |
| `accounts.spec.ts` | Sign-in prompts, on a third app server with a fake Supabase address; the sign-in wall after two lessons (`ANON_LESSON_LIMIT` in `App.tsx`), or three for learners who came to sing (`SINGER_ANON_LESSON_LIMIT`, so they reach Step Up), including mixed practice and shared links, and never for signed-in learners; a faked signed-in learner hitting closed checkout; deleting an account from settings, and its failure and live-subscription answers; telling Loops once that an account is confirmed; a singing link's "singing first" dropped for a returning learner whose account arrives |
| `tools.spec.ts` | Every free tool loads, and sample files arrive |
| `pro.spec.ts` | Pro features as a signed-in subscriber (`asPro` in `fixtures.ts`, on the accounts server): saved drills, melodic dictation, all-time stats; and drills leading free learners to the plans |
| `repeat.spec.ts` | "Repeat lesson" after a lesson, "drill what you missed" (free and Pro), replaying a finished lesson from the path, and the once-a-day "what Pro adds" card after a free learner's third session; the browser's Back from the results never finishing a lesson twice |
| `singing.spec.ts` | The voice check before the first singing lesson, "Find Home" never playing its answer, the `sing_attempt` event each singing question sends, and a refused microphone: in a browser "ask again" reopens the same lesson on a fresh page (a refusal lasts until reload), with steps to unblock the site when the browser has blocked it (`MicTrouble.tsx`). Sung tunes starting on the home note in the early lessons, and climbing a note a question in the later "Up the Scale" ones. Also Match the Pitch's coaching (`src/lib/singCoach.ts`): starting on the hummed note, how far off in words, the note replaying, the allowance narrowing, headphones mode switching off when the mic hears the note through a speaker, and Find Home never replaying its answer. A held note surviving a moment the detector loses the voice; sung tunes giving each note its time only while the mic listens (a singer starting late, a whole 15-note scale), and a tune with a note missed traced as sung, not skipped. Someone arriving on a singing lesson being offered singing lessons next. Sung tunes sitting around the hummed note. `fakeMic` in `fixtures.ts` stands in for the microphone (with `dropouts` for a voice that keeps cutting out), and `fakeSinger` sings whatever note a sung tune asks for (`data-sing-target`); headless WebKit refuses a made-up mic stream, so tests that need it to hear a tone run in Chromium only |
| `blog.spec.ts` | The best-apps post's updated date and lesson buttons, the three-question ear test (`site/ear-quiz.js`) with its score sharing, a post's top button starting a chosen lesson (`top_cta_lesson`), and counting clicks on links to other sites |
| `feedback.spec.ts` | What a wrong answer plays: the right interval beside the one picked, and Stable or Unstable's note resolving. In every other free ear lesson that has answer buttons (notes in a key, Tonic Triads, cadences, Major or Minor Key, Smooth or Rough, Higher or Lower, Same or Different, In Tune or Beating), the notes the trace says played after a miss; a "hear" button tapped mid-sound playing at once, and "next" after a miss bringing the next question straight away with the trace keeping only what was heard; and a missed last question playing its feedback, with "next" then opening the results (it used to end the lesson on the answer). Stable or Unstable's three steps (`src/lib/stabilityRamp.ts`): a short tune (finished or not?), the note alone after the home chord, then the note over it; three right moves up, two wrong moves back, and the lesson passes only from the last step. All Seven Notes' steps (1, 3 and 5 against 4 and 7, then 2), home sounding clear of the chord, and a missed stable note played after its leaning neighbour. Is It the Tonic?'s chords before the note, the way home after a miss, and the drone staying silent. Harmonic 4ths and 5ths' two steps: the notes one at a time, then together |
| `site-mascots.spec.ts` | fifths.io's animated mascots on the home page, the tools and a lesson page: one per page, its space held before it loads, loading only near the screen, greeting, a tap playing a move, and keeping still for reduced motion |
| `lessons.spec.ts` | The public lesson pages: index, a free page that starts its lesson, a Pro page, preview pictures, the sitemap and `llms.txt` |
| `share.spec.ts` | Sharing a medal, "your week" on the stats screen and the 7-day streak prompt: the picture, X, Reddit as a text post, and Escape |
| `paths.spec.ts` | The course switcher, and Read Music and Guitar lessons finished by reading the staff or neck the learner sees, including chord and scale shapes |
| `courses.spec.ts` | All six courses in the switcher; Rhythm counting and tapping (in time, steadily late, and out of time); a Theory and a History lesson finished by reading; Bass on a four-string neck; the path screen's side cards following the chosen course; unreleased courses locked as "coming soon" for learners but open to the owner's account |
| `traces.spec.ts` | Each question's trace (`question_trace`): the primer, the question and a replay as played, what was asked and answered, the music check, and a question left unanswered; the major-or-minor-third lessons playing and showing no key; a minor-key lesson's key labelled minor; Smooth or Rough playing two named notes on an instrument with harmonics; Higher or Lower narrowing its gap through the lesson from a new note each question |
| `mascots.spec.ts` | The animated mascots: a lesson intro's mascot at its size, greeting and playing a move when tapped; the path screen's small mascots; Major on stats; a lesson's mascot reacting only after an answer, and one mascot at a time with the medal; Pulse moving on each click at a rhythm lesson's tempo and never to a rhythm; the mascot showing which way a higher-or-lower sound went; and keeping still for reduced motion |

Useful forms: `npx playwright test e2e/audio.spec.ts --project=webkit`, `npx playwright test -g "paywall"`, `npx playwright show-trace test-results/<folder>/trace.zip`.

Rules for browser tests:

- **They must never reach production.** `playwright.config.ts` blanks the PostHog and Sentry keys, blanks Supabase or points it at a fake address, and `e2e/fixtures.ts` blocks all outside traffic. It also fakes sample files and RevenueCat. Keep both in place, and never point a test at a live URL.
- Every test fails if the page throws or logs an error. Don't filter out a new error to get a test passing; find out what it is first.
- Import `test` from `./fixtures`, not from `@playwright/test`.
- PostHog is off in tests. To check an event, set `window.__fifthsEvents = []` in an init script: `phCapture` (`src/lib/posthog.ts`) also pushes every event there.
- Tests are silent: `e2e/fixtures.ts` sends all audio through a gain of zero just before the speakers (headless browsers on a Mac otherwise play out loud). So tests count sounds started rather than listen for them. `sounds(page)` returns how many came from synths and how many from samples. Audio needs a real click to start; see `openEngine` in `audio.spec.ts`.
- When you add a test for a bug, put the old code back and check that the test fails. One test here passed on broken code until it was rewritten.
- Run new tests a few times with `--repeat-each=3`. Timing mistakes often pass on the first run.
- Only one Playwright run at a time per checkout: runs share ports and `test-results/`. If something else holds ports 5190–5192, `E2E_PORT_BASE=5290 npm run test:e2e` moves all three servers.
- Passing tests don't replace a check on a real iPhone for audio changes. Most production audio errors have come from Apple devices.
- In Safari on an iPhone, web audio is muted by the silent switch unless the page asks otherwise. `src/lib/audioSession.ts` sets `navigator.audioSession.type` to `playback` before any sound and to `play-and-record` only while the microphone listens, then back (Safari can leave it on `play-and-record`, which obeys the switch again). The native iOS app sets its own session in `ios/App/App/AppDelegate.swift`, so this runs on the web only.

## Changing the curriculum

Saved progress is stored by lesson id: the completed list (in the browser and in Supabase `profiles.completed_levels`), per-item mastery and review dates (`lessonId::item`), and session history. A curriculum change never edits that data, so:

- **Never rename or reuse a lesson id.** Change its name, items or position freely. A removed id just stops counting.
- **A lesson's public page address comes from its name** (`fifths.io/lessons/<slug>/`, see `src/lib/lessonPages.ts`), and shared medals link there. Renaming a lesson moves its page, so add the old slug to `OLD_SLUGS` there and the old address forwards to the new one.
- **Completed lessons stay completed** even if you add prerequisites. Adding a prerequisite can only lock a lesson someone hasn't finished yet.
- **Removing an answer from a lesson is safe:** `isStillAskable` in `src/lib/spacedReview.ts` drops saved items the lesson no longer asks, so reviews can't get stuck on them.
- **Teaching order lives in `TEACHING_ORDER`** in `src/curriculum.ts`. "Continue" on the path starts at the earliest lesson in it the learner hasn't passed (`getCurrentLevel`). "Next lesson" after a lesson offers the next one after it in this order (`getNextLessonAfter`), so a lesson someone skipped doesn't come back after every lesson they finish. Every new lesson goes into it after its prerequisites; `src/curriculum.test.ts` fails otherwise. **Learners who came to sing** (picked "sing in tune" in onboarding, or arrived new on a singing lesson by link; `settings.singingFirst`, "singing lessons: first" in Settings) get the next singing lesson they can start from both, before anything else, counting only singing prerequisites (Match the Pitch needs Higher or Lower otherwise), then the usual order once none is left (`PathPrefs` in `src/curriculum.ts`). Skipping singing turns it off, and so does signing in to an account that has listening lessons done elsewhere, when a link set it (a returning learner on a new device looks new until then). Before 2026-12-18 the order sent them to Higher or Lower and, after Find Home, to four listening lessons, and few came back.
- **There are six paths (courses):** ear training (`src/curriculum.ts`), Read Music (`src/curriculumRead.ts`), Guitar & Bass (`src/curriculumGuitar.ts`; Bass is a section in it), Rhythm (`src/curriculumRhythm.ts`), Theory (`src/curriculumTheory.ts`) and History (`src/curriculumHistory.ts`). Each has its own sections and teaching order (`READ_TEACHING_ORDER` and so on, collected in `PATH_TEACHING_ORDER`), and a lesson's prerequisites must be in its own path. Lesson ids are unique across all of them. A new path needs its `PathId` in `src/types.ts`, an entry in `PATHS` and `PATH_TEACHING_ORDER`, and an icon in `PATH_ICONS` (`src/routes/Path.tsx`). **Only released courses are open:** `RELEASED_PATHS` in `src/lib/courseAccess.ts` (today just ear training). The others show locked in the switcher as "coming soon", and their lessons can't be started, not even by a `?start=` link, except by the owner's signed-in account (`src/lib/owner.ts`) and in local dev. To release a course, add it to `RELEASED_PATHS`, and check its copy and lessons on a phone first. The browser tests' accounts server turns the preview off (`VITE_COURSE_PREVIEW=off`) to test what learners see. Public lesson pages cover ear training only (`lessonsInPath('ear')` in `scripts/lesson-data.ts`); some names repeat across courses ("All Four Triads"), so give each other course its own folder (`/lessons/guitar/<slug>/`, `/lessons/read-music/<slug>/`) and keep ear training's pages where they are, since those addresses are live and in the sitemap.
- **Guitar chord and scale shapes** are data in `src/notation/shapes.ts`: each note's string, fret offset and degree. A test checks every degree against its pitch, so add a shape there and its lessons get questions, answers and explanations for free.
- **Lessons outside ear training are visual** (types `reading` and `fretboard`): something to look at (or hear), then an answer. `buildVisualQuestion` in `src/notation/questions.ts` builds them all and hands Rhythm, Theory and History kinds to `src/rhythm/questions.ts`, `src/theory/questions.ts` and `src/history/questions.ts`. The staff, neck and question area are in `src/components/notation/`; rhythm notation and the tap pad in `src/components/rhythm/`. A lesson's items say what's tested (`treble:F#4`, `s0f3`, `b0f3` on the bass, `pmin_e:b7`, `rh_q-e-e-h`, `rn_5`, `fact_opera_birth`); each module lists its formats at the top. `src/notation/questions.test.ts` builds every item of every visual lesson, and each module has its own tests that read the drawing back and check it matches the answer.
- **Stable or Unstable teaches in steps** (`stabilityRamp: true`, `src/lib/stabilityRamp.ts`): a three-note tune ending on the note, then the note alone after the home chord, then the note over the chord, which is what reviews ask. A note over the held chord on its own sounds like a coloured chord (add9, maj7), so learners were near guessing on it. Harmonic: Fourths, Fifths and Octaves uses the same moves over two steps (`brokenFirst`): the low note, the high note, then both, before both together only, because learners named 4ths and 5ths 80% right one after the other and at chance together. Each move sends PostHog `lesson_step`. A lesson's `detour` is offered on the results screen after a second failed attempt (`src/lib/detour.ts`), so a stuck learner keeps moving; a detour the learner has already passed is offered only if the lesson builds on it, as a round of practice before trying again.
- **All Seven Notes adds notes in steps** (`itemSteps`, the same moves and `lesson_step`, passing only from the last step): 1, 3 and 5 against 4 and 7, then 2 as well, then 6, every question the note over the home chord, asking "Does the note rest or lean?". Learners passed it 23% of the time (Dec 2026), right on 4 and 7 (a semitone from a chord note) but near chance on 2, 5 and 6. It has no tune step: a tune ending on 5 sounds unfinished though 5 is stable. Its notes all sound in the octave above the home chord, 2 to 7 above the tonic and 1 at the octave (`clearOfChord`), so none is a chord note struck again (1 and 5 used to be the chord's own top note and 5th, so nothing new sounded) and the register gives nothing away (6 and 7 used to be the only notes under the chord's top). After a miss a stable note comes after the note that leans onto it (7 onto 1, 4 onto 3, 6 onto 5), in both Stable or Unstable lessons, and 5's explanation says it rests even though it can lead home. Its detour is the stepped Stable or Unstable.
- **Is It the Tonic? sets the key before every note** (`afterHalfCadence`): chords that stop on V (I–IV–ii–V, as Find Home plays them), then the note, in a new key each question and with no primer. The tonic comes up half the time (`balanceGroups`: pick the answer, then a note for it), because at 1 in 7 pressing "Not Tonic" every time passed. After a miss the note walks home by step (home itself is played after V), with a line saying why. The drone setting stays silent in it (`noDrone`): it holds the tonic, which is the answer. A test fails if any lesson with answer groups can be passed by pressing one answer every time.
- **Same or Different and Higher or Lower narrow as they go** (`src/lib/foundations.ts`): a new starting note each question, and the gap shrinks by thirds of the lesson (a whole tone, a semitone, then sometimes half a semitone, either way; leaps of 4–7 semitones, then 2–3, then 1–2), recorded in each trace's `acoustic.semis`. Until 2026-12-18 they played one note all lesson with a fixed or wide gap (G4 against G4 or A4; never under 3 semitones), so 94–99% passed and they measured nothing.
- **Every wrong answer plays something** (`feedbackPlan` in `src/lib/feedbackSounds.ts`, played by `autoPlayFeedback` in `App.tsx`, with a "hear" button for each sound). Where the answer is one of several things of the same kind, it plays the right one, then the one picked, from the same note or in the same key, so only the difference changes: intervals; a note in a key (the home chord, then the note where the question played it, for each); chords on the question's root; a cadence's last two chords (V–I against IV–I); Major or Minor Key's two scales going up from the same home note; Smooth or Rough's pair note by note and together, then a pair of the other kind on the same note (a 5th against the tritone, an octave against the major 7th); and the foundations' two notes as they were and as the answer picked would have them. Stable or Unstable and Is It the Tonic? play the note resolving or walking home instead. Each plan lasts under about 5 s; each sound starts once the one before has finished (the engine returns its length). "Next", leaving, or a tap on a "hear" button cuts them (`cutPlayback` in `audioEngine.ts`): what's sounding fades in 50 ms and nothing queued starts, so the next question or the tapped sound starts at once, and the trace drops what was never heard. A Tone PolySynth queues later notes on timers releaseAll can't reach, and a Sampler forgets a note once it's given a length, so the engine tracks both (`makeCuttable`); until 2026-12-18 "next" waited up to 2.5 s instead. Until 2026-12-18 only intervals and the Tonality notes played anything, and learners' traces read "Nothing was played after the wrong answer". A new lesson type needs a plan here, and `src/lib/feedbackSounds.test.ts` fails for a free ear lesson with answer buttons that has none. Singing, rhythm and the Pro chord lessons (inversions, progressions, jazz) have no plan yet.
- **Every question stays in the key its lesson just set.** The primer plays the lesson's own mode (minor lessons get a minor scale or cadence, `isMinorLesson` in `App.tsx`); sung tunes are sung in the primer's key (they were fixed in C after a primer in a random key until 2026-12-17); and interval questions pick a root whose other note is in the key too (`filterDiatonicItems` in `src/scaleContext.ts`), falling back to the allowed roots when none exists. Where that fallback would leave the key on purpose, the lesson sets no key at all: Tonic and Dominant Major vs Minor Thirds (`primerKind: 'none'`, a new starting note each question), because after a major scale the minor 3rd's top note was the one outside it, which gave the answer away. A lesson with no key heard shows no key label and its traces record none (`keyHeard` in `App.tsx`). To check every free ear lesson in the browser: `npx playwright test -c playwright.sim.config.ts e2e/sim/audit.sim.ts` (it lists any note outside the key, per question). Cadences (the cadence lessons, cadence primers, Find Home, Is It the Tonic?) are voice-led around E4 with the root in the bass (`src/lib/voiceLeading.ts`); until 2026-12-18 each chord was built from octave 4, so they leapt by key (in G, G4 down to C4).
- **Sung tunes start on the home note** (`sing_sequence` lessons, `sequenceTransposeStep` 0 by default). The later "Up the Scale" lessons (Thirds, Triads, Pentachords) start on home in each key and then climb a note a question within it (`sequenceTransposeStep: 1`, with `questionsPerKey` setting how far), so the steps change size as the tune moves. Until 2026-12-17 every sung lesson moved, and only when the key changed, so a tune could start on the 4th straight after a new key's scale; learners skipped those. Each note of a sung tune gets 6 s, counted only while the mic is open (not during the permission prompt, the tune itself, which keeps the mic muted for up to 8 s, or a replay); until 2026-12-18 the clock started with the question, so note 1 of a long tune was skipped before the learner could be heard. **Where sung notes are played:** every singing lesson accepts any octave, so notes are played where a speaker carries them and sung where the voice is. Tunes are built in the octave that suits the learner's hummed note from the voice check (`tuneForSinger` in `src/lib/singCoach.ts`), and Match the Pitch and Find Home work around that note (`matchPitchTarget`, `findHomeTarget`); a hum above A4 counts an octave lower (`singableHome`: it's the detector catching an overtone), and anything played below A2 or above E5 moves by an octave (`audibleNotes`). Until 2026-12-18 tunes came from the coarse voice range and dropped an octave in keys F# to B, so a "lower" voice got tunes from F#2 (92 Hz), and a hum caught at E5 asked for notes up to B5. A held note (Match the Pitch, Find Home) carries on through up to 250 ms of the detector losing the voice (`DROPOUT_GRACE_MS` in `src/lib/singCoach.ts`); before, one lost frame restarted it.
- **A lesson's mascot and medal colour follow its place in `CURRICULUM`** (`segmentPaletteName(segmentId, index)`, five colours in turn), so adding a lesson changes them for every lesson after it in the same course, including the lesson pages' preview pictures at the next site deploy.
- **A single note in a key is named by number, a chord by Roman numeral** (`formatDegree` in `src/lib/degreeNotation.ts`): under the default "Roman" setting a scale-degree question's buttons, its feedback ("That was 4. It leans down to 3.") and its trace say 1–7 (♭3, ♭6 and ♭7 in minor), and chord lessons say I, ii, V7. Until 2026-12-18 single notes showed as chords (I, iii, IV), which beginners read as chord symbols. The "Numbers" setting uses numbers for chords too, and "Solfège" syllables.
- **Smooth or Rough plays on notes with harmonics** (`consonanceVoice` in `src/audioEngine.ts`): the learner's instrument once its samples have loaded, otherwise a synth with eight harmonics, never a sine. Two sine tones only sound rough when they are close together, so a sine tritone or major 7th sounds smooth and a minor 3rd around middle C rough-ish; learners were marked wrong for hearing that (until 2026-12-18). The other Foundations drills (same or different, higher or lower, in tune or beating) stay on sines on purpose. The music check (`checkTrace`) tests each answer's interval.
- **Rhythm tap questions never play the rhythm first** (that would give the answer away), and `gradeTapsSteady` in `src/lib/rhythmGrader.ts` forgives one steady delay (touch screens, Bluetooth) but not uneven timing. Every rhythm in a lesson's `rhythmPool` must fill its bar exactly; `src/rhythm/model.test.ts` checks.
- **History facts** are in `src/history/content.ts`, right answer first. Keep to well-established facts, and soften anything sources disagree on. The listening passages (`src/history/styles.ts`) are generated to show one hallmark each and play on the learner's instrument; the lessons say so.

## Question traces

Every question a learner meets is recorded as a trace (`src/lib/questionTrace.ts`): the lesson, key and step, every note that sounded (the key primer, the question, replays, what played after the answer) with its time, length and instrument, the prompt and the answer buttons as shown, the answer, whether it was right, how long it took, and a readable paragraph of all that for a person or a language model. The notes come from the instruments themselves (`tapInstrument` in `audioEngine.ts` reports to `src/lib/soundLog.ts`), so a trace says what was played, not what the lesson meant to play. The app labels each sound's phase (`setSoundPhase`); a new sound path needs nothing else, but a new instrument must go through `tapInstrument`.

- **Where:** PostHog `question_trace` for everyone (props `trace`, `text`, `level_id`, `right`, `check_ok`); Supabase `question_traces` (one row per question, own rows only, `supabase/migrations/20261213_question_traces.sql`) for signed-in learners. Traces wait on the device (`src/lib/traceStore.ts`, newest 300) and sync with progress, so lessons done before signing in are uploaded too. Deleted with the account and by "reset progress".
- **The music check:** `checkTrace` compares what played with the answer: interval sizes and direction, chord notes, a note's place in the key, the home chord, and the primer staying in the key. In the app a mismatch goes to Sentry as `question_trace_mismatch`; `src/audioEngine.trace.test.ts` plays every interval, chord, note-in-key and primer in all 12 keys through the real audio engine and fails on any mismatch (it found every octave playing as a unison, fixed 2026-12-13). It can't hear a mistuned sample file.
- **Reading them:** see "Question traces" in `.claude/skills/user-status/SKILL.md`.
- **Pretend learners and the lesson audit** (`e2e/sim/`, run with `-c playwright.sim.config.ts`, not part of `npm run test:e2e`): `learner.sim.ts` plays learners with hidden ways of hearing through lessons and saves their traces; `audit.sim.ts` plays a few questions of every free ear lesson and checks every trace. They read the current question from `window.__fifthsQuestion`, which only local development sets. `scripts/trace-features.mjs` turns traces into a fact sheet and `scripts/diagnose-prompt.md` asks a model for a diagnosis; `scripts/traces-from-rows.mjs` rebuilds traces from compact PostHog rows of a real learner.

## Mascots

Fable, Noir, Major and Pulse are animated drawings: `src/mascots/<key>.svg` (every moving part in its own group), `<key>.json` (faces, actions, framing) and the shared animations in `mascot.css`, drawn by `src/components/Mascot.tsx` (`<Mascot name face view act />`, or `ref.play('beat')`). `design/STYLE.md` is the style guide, so they stay one cast: read it before changing or adding a face, action or mascot. `python3 design/build.py` builds an audition page (`design/mascots.html`) to try every face and action, beside the original pictures in `design/reference/`. fifths.io shows them too: `<span class="fifths-mascot" data-mascot="noir" data-view="bust">` plus `/mascots/mascot.js`, built from these files by `npm run build:site-mascots` (sizes in `site/styles.css`, one mascot per page). Canvas pictures can't use the live drawing, so `npm run build:mascots` renders the PNGs from the same files. `src/mascots/mascots.test.ts` checks every face and action exists. In rhythm lessons Pulse keeps time on the clicks the app plays (`audioEngine.onClicks`, only from `playRhythmBar`): never on a rhythm, which some questions ask the learner to find. After an answer about direction the lesson's mascot shows which way the sound went (`answerReaction`).

## Free and Pro copy

Whenever something moves between free and Pro, or the price changes, check every place that describes the plans in the same change. Customers see all of these, and a plan that lists features nobody gets (or hides ones they do) is a false promise.

- What's actually Pro: `tier: 'pro'` on lessons in `src/curriculum.ts`, the Pro-only screens (`src/routes/CustomPractice.tsx`), and the `isPro` checks in `src/routes/Stats.tsx`.
- In the app: the plan cards and headlines in `src/routes/Paywall.tsx`, the free-plan card in `src/routes/Settings.tsx`, the Pro card in `src/components/UpsellCard.tsx`, the "what Pro adds" card on the results screen (`src/routes/Results.tsx`, shown once a day after a free learner's third session, `PRO_OFFER_AFTER_SESSIONS` in `App.tsx`), the banner in `src/routes/Stats.tsx`, and the price in `PRODUCT_VALUE_USD` in `src/lib/billing.ts`.
- In `llms.txt`: the plans paragraph in `scripts/build-lessons.mjs`.
- On fifths.io: the pricing blocks, FAQs and meta descriptions in `site/index.html`, `site/jazz/`, `site/classical/`, `site/transcribing/` and `site/returning/`, the pricing clause in `site/terms/index.html`, and the "Pricing:" lines and comparison tables in `content/blog/*.md`.

`grep -rn '9.99' src site content` finds most of them (other apps' prices in the blog's comparison tables are theirs; leave those). Pro is one monthly plan at $9.99, with no discount, since 2026-11-25. Before that it was $4.99 off a crossed-out $9.99, using the `LAUNCH` discount code ($5.00 off, forever), which still exists in RevenueCat, switched off. `LAUNCH_DISCOUNT_CODE` in `src/lib/billing.ts` is empty; bringing a discount back means setting it and showing the crossed-out price on the Paywall and fifths.io together. The paywall's line under "subscribe" says how Pro renews and links the terms and privacy policy, so the RevenueCat checkout doesn't need its own terms checkbox (which hides Apple Pay until ticked). RevenueCat can't change a Web Billing product's price once saved, so a new price is a new product swapped into the offering; existing subscribers stay on theirs.

## Sharing

Learners can share a medal (the "mastered" screen), their week (the stats screen, and a prompt at 7, 14, 30… day streaks) and their ear-test score (blog). The pictures are drawn by `src/lib/shareCards.ts`, which also draws each lesson page's preview picture at build time. Shared links open the app on that lesson (`appShareUrl` in `src/lib/share.ts`; Pro lessons open the path), tagged `utm_source=share`, and that first lesson's intro says "Shared with you… try it yourself".

- Nothing personal goes in a shared link or picture: no name, email or account id.
- Reddit gets a text post with the picture saved for the learner to add, never a bare link, and they pick the community. Reddit flags domains that many accounts drop links to, and removes posts that read like ads.
- Never reward sharing (Pro days, streak freezes): it breaks Reddit's spam rules and makes the posts look bought.
- PostHog: `share_opened`, `share_clicked` and `share_completed` with `kind` (medal, week, streak), `target` and `format` (picture or clip); `blog_quiz_shared` on the site.
- A medal can also be shared as a 3.6-second clip (the medal pops in, confetti, the mascot hops), recorded in the browser from the same drawing (`achievementScene` in `shareCards.ts`, `src/lib/shareClip.ts`): MP4 where the browser can record it, WebM otherwise, and not offered where it can't record at all. It's only made when the learner picks it.

## Deleting accounts

Signed-in learners delete their account from Settings (`DeleteAccount` in `src/routes/Settings.tsx`, `deleteAccount` in `src/lib/syncEngine.ts`). The app calls `functions/api/delete-account.js` on fifths.io, which removes the RevenueCat customer, the Loops contact, the D1 waitlist row, the `sessions` and `profiles` rows, and then the Supabase account, in that order, so a failed run can be retried. It refuses (409) while a subscription will still renew, because deleting the customer doesn't stop the store charging. The app then signs out locally and clears this device's progress. Apple requires this inside the iOS app.

It needs `SUPABASE_SERVICE_ROLE_KEY` as a secret on `fifths-marketing` (the Supabase secret key), and `REVENUECAT_SECRET_KEY` (RevenueCat's v1 secret key, set 2026-11-17); without that one it would skip RevenueCat and let a renewing subscriber delete their account. Add any new table holding a learner's data to the function, and say so in `site/privacy/index.html`.

## Reminder emails

Once a day at 16:00 UTC, the Worker in `workers/daily-nudges/` calls `functions/api/daily-nudges.js` on fifths.io, which tells Loops who has stopped practising. It sends one Loops event per learner: `missed_a_day` (last lesson 20–44 hours ago), or `inactive_14_days`, `inactive_30_days` or `inactive_60_days`. Each carries `streakDays`, `lessonsDone`, `daysSinceLastSession` and `appUrl`. Loops workflows triggered by those events send the emails, and Loops skips anyone who unsubscribed. Only confirmed accounts with synced lessons count; learners who never sign in can't be reached. The function does the work because fifths-marketing holds the Supabase and Loops keys, and Pages Functions can't run on a schedule, hence the separate Worker. Tests: `src/lib/dailyNudgesFunction.test.ts`.

- Both need the secret `NUDGES_SECRET`, with the same value: `npx wrangler pages secret put NUDGES_SECRET --project-name=fifths-marketing` and `npx wrangler secret put NUDGES_SECRET --config workers/daily-nudges/wrangler.toml`.
- See what a run would send, without sending: `curl -X POST 'https://fifths.io/api/daily-nudges?dry=1' -H "Authorization: Bearer $NUDGES_SECRET"`.
- Deploy the Worker (after the site, which carries the function): `npx wrangler deploy --config workers/daily-nudges/wrangler.toml`. Its logs: `npx wrangler tail fifths-daily-nudges`.
- A second run the same day sends nothing new (Loops' Idempotency-Key). An event with no workflow behind it in Loops is recorded and sends nothing, so set up the workflows before the Worker goes live.

## Deploy

Both deploys go live immediately. Run them from the repo root, not from inside `site/`, because `functions/` and `wrangler.toml` are read from there.

**App:**

```bash
VITE_RELEASE_SHA=$(git rev-parse --short HEAD) npm run build:web
npx wrangler pages deploy dist --project-name=fifths-app --branch=main --commit-dirty=true
```

Setting `VITE_RELEASE_SHA` tags Sentry errors with the release. `build:web` refuses to build without the Supabase, PostHog, Sentry and production RevenueCat keys (`requireReleaseKeys` in `vite.config.ts`): a build without them still plays lessons, so nothing looks broken, but sign-in, sync, analytics, error reports and checkout are silently off. Building from another checkout or worktree means copying `.env.local` and `.env.production.local` into it first.

**Site:**

```bash
npm run predeploy:site
npx wrangler pages deploy site --project-name=fifths-marketing --branch=main --commit-dirty=true
```

`predeploy:site` updates the dates in `site/sitemap.xml`, so there's a small change to commit after a site deploy.

The Pages Functions in `functions/` go live with the site deploy, at fifths.io. When an app change calls a new function, deploy the site first.

**Tag every production deploy**, so `git` knows what's live and what shipped when. Deploy from a clean, committed tree, then tag the commit you deployed: `deploy/app/<date>-<commit>` or `deploy/site/<date>-<commit>`, with the time, the Cloudflare deployment URL (the "Take a peek" link wrangler prints) and, for the app, the bundle name in the message:

```bash
git tag -a deploy/app/$(date -u +%F)-$(git rev-parse --short HEAD) \
  -m "app.fifths.io production deploy" -m "Deployed: $(date -u '+%F %H:%M') UTC" \
  -m "Cloudflare deployment: https://<id>.fifths-app.pages.dev" -m "Bundle: assets/index-<hash>.js"
git tag -l 'deploy/*'                      # every deploy, by site and date
git for-each-ref --sort=-creatordate --count=1 --format='%(refname:short)' refs/tags/deploy/app    # what app.fifths.io is running
git for-each-ref --sort=-creatordate --count=1 --format='%(refname:short)' refs/tags/deploy/site   # what fifths.io is running
git log deploy/app/2026-11-15-e7555cc..deploy/app/2026-11-15-96da5d2 --oneline   # what a deploy shipped
```

Tags before 2026-11-15 19:00 UTC were added afterwards from Cloudflare's list, which gives only the day. Each tag's date is the deploy time (estimated for those), which is what the "what's running" commands sort by. Don't use `git tag -l … | tail -1`: it sorts by name, so two deploys on one day come out in hash order.

**After either one**, load the live site and check for errors:

```bash
curl -s https://app.fifths.io/ | grep -oE 'assets/index-[^"]+\.js'   # the new bundle is being served
curl -sI https://fifths.io/tools/ | head -1
```

Then watch Sentry for new issues. To roll back, promote an earlier deployment in the Cloudflare dashboard; `npx wrangler pages deployment list --project-name=fifths-app` shows the history.

Everything is hosted on Cloudflare. The old GitHub Pages copy and its workflow were removed on 2026-11-25; parts of `docs/deploy-checklist.md` still describe GitHub Pages and are out of date on hosting. This file is right.

## Services

| Service | Used for | Notes |
|---|---|---|
| Sentry | Errors | Org `ketabian-llc`, project `fifths-web`. Resolve fixed bugs so they reopen if they return. Archive only expected noise, like people refusing the mic. React `insertBefore`/`removeChild` NotFoundErrors came from browsers translating the page (FIFTHS-WEB-20, 21, 24); `src/lib/translateSafeDom.ts`, installed first in `main.tsx`, now stops them and sends PostHog `page_translated_dom_conflict` once when it does. |
| PostHog | Analytics | The same project covers the site and the app. Both send to `/ingest` on their own domain, which `functions/ingest/[[path]].js` forwards to PostHog (Vite's proxy does it in dev), because tracker blockers drop requests to posthog.com; the native apps go direct. `functions/api/account-confirmed.js` also sends `account_confirmed` from the server, once per confirmed account, so that count is complete even for browsers that block everything. |
| Supabase | Accounts and sync | Project ref `azsedefwatnqjogotudi`. The secret key is only on `fifths-marketing`, for deleting accounts. Sign-in emails (Confirm signup, Magic Link) go out through Loops' transactional templates (`loops-templates/`) and carry both a link and a code (`{{ .Token }}` as the `token` data variable); the sign-in sheet takes the code (`verifyEmailCode` in `syncEngine.ts`), because mail scanners, link previews and private tabs use links up. A used link lands on a "link already used" sheet. |
| RevenueCat | Payments | The web SDK is a lazy import in `src/lib/billing.ts`. On the web and Android it starts only for a signed-in account that Supabase's server has confirmed (`syncEngine.ts`), configured with that account's id: visitors send RevenueCat nothing. The iOS app is the exception, because Apple doesn't allow requiring an account to buy: it bills an anonymous ID from launch, moves it to the account with `logIn` once confirmed, and its paywall has "restore purchases". |
| Loops | Email | The key exists only as a Cloudflare secret, on `fifths-marketing`. So server code that writes to Loops lives in `functions/` and is served from fifths.io, like `functions/api/wants-pro.js`, which the app calls cross-origin. Tests for files in `functions/` go under `src/`, because Cloudflare turns every file in `functions/` into a route. Contacts come from Loops' Supabase sync (a trigger on `auth.users`), which adds one as soon as someone asks for a magic link, confirmed or not. So once Supabase's server confirms an account, the app calls `functions/api/account-confirmed.js` (`src/lib/loopsConfirm.ts`), which sets `emailConfirmed` and sends the `account_confirmed` event. Send people who got in their emails from that event or property, not from "contact added". The daily reminder events come from `functions/api/daily-nudges.js` (see Reminder emails). |
| Cloudflare D1 | Waitlist | Database `fifths`, used by `functions/waitlist.js`. |

## Further reading

- `docs/audio-samples.md`: instrument sample sources, licences, and a to-do list for the app
- `docs/seo-plan.md`, `docs/google-ads-strategy.md`: growth plans
- `docs/growth-findings-2026-10.md`: what the data showed in October 2026
- `docs/product-plan.md`, `docs/curriculum-roadmap.md`: product direction
- `docs/guitar-teaching.md`: how the Guitar path teaches the neck (one pattern of 4ths, one bend at G–B), the Bass section, its sources, and rules for new guitar lessons
- `docs/courses.md`: how the Rhythm, Theory and History courses work, and what to build next in each (Composition is in `docs/curriculum-roadmap.md`)
