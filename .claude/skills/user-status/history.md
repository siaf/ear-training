# User status checks

One entry per check, newest last. Aggregates only: no names, emails or account ids. The next check starts its window from the last entry.

## 2026-11-19 ~23:00 UTC (window 17–19 Nov)

- Sign-ups: 9 in 3 days (2, 4, 3), 8 confirmed. Every confirmed new account finished at least 2 lessons, most 3–5.
- Traffic: ~60 a day on fifths.io, 13–16 a day in the app.
- Plans and purchases: 3 people saw the plans page, nobody picked a plan. No customer purchases (all purchases were the owner's tests).
- Sign-in wall shown to 3 people.
- Worst quits: Same or Different Rhythm (6 quits, 4 people), Higher or Lower (3/3), Melodic 4ths & 5ths ascending (3/2), Tap Back (2/1).
- Sentry: one new iPhone "Failed to start the audio device" (FIFTHS-WEB-1W); old-version errors (1P, 1T, 1V).
- Deployed after this check: `deploy/app/2026-11-19-6a5320a` (rhythm lesson made easier and split, Tap Back fixed and moved later, old app copies reload). Watch whether rhythm quits drop.

## 2026-11-20 ~21:00 UTC (window 19–20 Nov)

- Sign-ups: 3 on the 19th, 2 on the 20th, all confirmed. 40 accounts in total.
- One new learner did 13 lessons in 17 minutes (9 completed), including the new Same or Different Rhythm at 5/10 (guessing level). Another passed all 3 lessons they tried.
- Returning learners: none. Nobody who signed up 16–19 Nov came back after their first day.
- Traffic: 45 on fifths.io that day so far; 8 app visitors in PostHog.
- PostHog missed both new learners (Opera and Firefox, trackers blocked). Supabase is the reliable count of signed-in learners.
- 4 visitors went into a lesson from fifths.io (2 from the singing blog post into Match the Pitch, 1 from the Interval Ear Trainer after ChatGPT sent them there, 1 from a lesson page via Google); all left within about 2 minutes.
- Purchases: none.
- Sentry: old-version errors stopped after the deploy; one new "removeChild" on the guitar fretboard tool page (FIFTHS-WEB-N, browser extension or translation).

## 2026-11-25 ~19:45 UTC (window 18–25 Nov, with weekly trend)

- Sign-ups (Supabase, rolling 7 days): 18, all confirmed, up from 15 and 11 in the two weeks before. 50 accounts in total (48 confirmed).
- Active signed-in learners: 20 in the week (14, 9 before). Lessons: 233 (265 the week before, inflated by one learner's 127-lesson day on the 16th).
- Returning learners: 7 came back on a later day (3 and 1 the weeks before). 5 of the 17 who signed up 18–23 Nov came back on another day (~30%), against none at the last check. One 8 Nov learner is still active (6 days in all).
- Traffic (PostHog, Mon-start weeks): fifths.io 87 → 256 → 299 → 373, then 177 in the first 3 days of this week (~60 a day). App visitors 10 → 29 → 49 → 71, then 37 in 3 days. Sources: Google ~150, ChatGPT 92, Bing 19, DuckDuckGo 11.
- Plans and purchases: 7 people saw the plans, 2 started checkout (both iPhone, both just-signed-up heavy learners, both cancelled; one tried twice and came back to the plans 5 more times). No purchases.
- Worst quits: Harmonic 4ths & 5ths (16 quits, 7 people), Match the Pitch (16/9), Consonance (8/2), Higher or Lower (7/6), Major or Minor Key (6/3). Stable or Unstable averages 48% (guessing on two choices); Same or Different Rhythm still 55% after the 19 Nov change.
- Sentry: quiet. New FIFTHS-WEB-1X (Supabase sync "Load failed" on /paywall, 2 events) lines up with both would-be buyers returning to the plans page on iPhone. FIFTHS-WEB-1W (iPhone audio device) once on the 19th.
- Deployed after this check (2026-11-25 ~21:15 UTC, tags deploy/app|site/2026-11-25-b9ccbc0): PostHog through `/ingest` on our own domains, plus a server-side `account_confirmed` event. Once live, PostHog's visitor and event counts will rise because blocked browsers start counting: that's measurement, not growth. Compare like with like (Supabase for sign-ups and lessons). Also built: Stable or Unstable split in two and played over the home chord, Harmonic 4ths & 5ths split (new Fifths and Octaves first), wrong answers now play the difference, try-it buttons at the top of the singing and interval comparison posts, and outbound link clicks (`outbound_link_clicked`). Check those lessons' quit rates and accuracy next week.
- Also deployed 2026-11-25 ~21:58 UTC (deploy/app|site/2026-11-25-c03d771): Pro is $9.99/month with no discount (was $4.99 via the LAUNCH code, now inactive in RevenueCat), the paywall shows the renewal and terms line, RevenueCat's terms checkbox is off, and Apple Pay and Google Pay show in checkout (verified on the owner's iPhone). Checkout is branded (cream panel, coral button, Pro description). Next checks: did anyone pay $9.99, and how many checkout opens. Review the price test around 2026-12-23. PostHog has annotations at both deploys.

## 2026-11-27 ~05:20 UTC (window last 24 h, 26–27 Nov)

- Sign-ups (Supabase): 6 accounts, 5 confirmed (one never clicked its link). 57 accounts in total.
- Signed-in learners: 4 synced 36 lessons (avg accuracy 76%); 3 of them did 9–14 lessons each on their first day. The 5th confirmed account (Mac Safari) synced none.
- Returning learners: none in Supabase or PostHog (nobody who signed up before the window came back in it).
- Traffic (PostHog): 74 people on fifths.io (Google 20, DuckDuckGo 7, Bing 3, direct 37), 18 in the app. 12 started a lesson, 8 finished one; 43 lessons completed.
- Plans and purchases: 3 people saw the plans, nobody opened checkout, no purchases.
- Worst quits: Higher or Lower (7 quits, 4 people, 5 of 11 finished), Find Home / resting tone (4/3), Stable or Unstable (2/2), Harmonic 4ths & 5ths (2/2, the old lesson). Consonance 12 of 13 finished, Match the Pitch 7 of 9 with no quits.
- Sentry: two new auth issues, both one Mac learner at 04:19–04:23 UTC on release c03d771: FIFTHS-WEB-1Y "Email link is invalid or has expired" (9 events) and FIFTHS-WEB-1Z "email rate limit exceeded". Supabase logs: sign-in worked twice in Safari (sync ran, empty profile pushed), but the tab where they'd done 2 lessons stayed signed out; they reopened the used links ~10 times from Safari and Chrome on an iPad, and a link-preview bot fetched them too. Most likely a Safari private window (each private tab has its own storage, so the signed-in tab and the lesson tab never share). supabase-js 2.104 keeps a session on a reused link, so it isn't the app signing people out. Disposable-looking inbox.

## 2026-11-28 ~15:15 UTC (window since 2026-11-27 05:20 UTC, ~34 h)

- Sign-ups (Supabase): 6 accounts, 5 confirmed. 63 accounts in total. One person made two (an unconfirmed one, then one with another address a minute later).
- Signed-in learners: 5 synced 36 lessons (avg accuracy 75%); the newest did 22 lessons within its first ~20 minutes.
- Returning learners: none again (third check in a row).
- Traffic (PostHog): 105 people on fifths.io (Google 49, direct 39, DuckDuckGo 8, Bing 4, Brave 2, Meta AI 1, Gemini 1), 32 in the app, 17 arrived straight into a lesson. 25 started a lesson, 15 finished one; 50 lessons completed.
- Plans and purchases: nobody saw the plans, no checkouts, no purchases.
- Worst quits: Higher or Lower (4 quits, 3 people, 7 of 11 finished), old Harmonic 4ths & 5ths (0 of 6 finished, 2 quits). Consonance 22 of 23 finished; Match the Pitch 10 of 19 finished with 1 quit.
- Sentry: FIFTHS-WEB-22 new: Google sign-in fails at once on iOS 15 Safari ("auth health unreachable", 8 tries by one learner in Indonesia). `assertAuthReachable` uses `AbortSignal.timeout`, which Safari before 16 lacks, so the check always throws there. That learner then used email, signed in in another browser context (likely the mail app's in-app browser), stayed signed out in Safari, and reopened the used link 3 times (FIFTHS-WEB-1Y, now 12 events, 2 people): the same pattern as 27 Nov, which the held sign-in-code change addresses. FIFTHS-WEB-20/21: React insertBefore NotFoundError on /practice in the Google app on iOS 16 with a Ukrainian locale, most likely page translation. Noise.
- App deploys still on hold (sign-in emails not yet carrying a code).

## 2026-11-30 ~00:30 UTC (window since 2026-11-28 15:15 UTC, ~33 h)

- Sign-ups (Supabase): 7 real accounts, all Google, all confirmed (plus the owner's 3 test accounts from 28 Nov, still not deleted). 70 real accounts in total.
- Signed-in learners: 8 synced 79 lessons (avg accuracy 75%); one new learner did 33 lessons in their first ~15 minutes, mostly Consonance.
- Returning learners: none (fourth check in a row).
- Traffic (PostHog): 138 people on fifths.io, 42 in the app, 19 arrived straight into a lesson. 30 started a lesson, 18 finished one; 98 lessons completed.
- Plans and purchases: 3 people saw the plans, no checkouts, no purchases. Plan views have been steady at ~1.5 people a day since 15 Nov (no drop after the 25 Nov checkout change); real checkout opens: 2 people ever (21 and 24 Nov, at $4.99), none since the price went to $9.99. The 25 Nov 22:00 iPhone checkout opens were the owner testing Apple Pay while signed out.
- Worst quits: Higher or Lower (5 of 18 unfinished), Match the Pitch (13 of 26 finished), Same or Different (4 quits, 2 people). Too small to read much into.
- Reminder emails: the Worker ran at 16:00 UTC 29 Nov (success) and the function made ~5 Loops calls without error, but both reminder workflows show 0 sends. 4 confirmed learners were due (3 missed_a_day, 1 inactive_14_days); one of them is unsubscribed. Cause not yet found.
- Sign-in: the iOS 15 fix is live and no used-link errors since, but "auth health unreachable" still blocked Google sign-in for 2 people on 29 Nov (Brave on Linux in India, Chrome on Android in South Africa): the fetch to supabase.co fails outright there, so it's the network or a blocker, not the old Safari bug. No email sign-ins since the code change, so the code path is unproven with real learners.
- Sentry: one new, FIFTHS-WEB-24 (React insertBefore on /practice, Android Chrome in Spanish; the third of these, likely page translation). 1Y, 1Z and 22 have not come back.

## 2026-11-30 ~16:30 UTC (window last 24 h, 29 Nov 16:30 – 30 Nov 16:30)

- Sign-ups (Supabase): 4 accounts, all Google, all confirmed; each synced 5–12 lessons on day one. 75 accounts in total.
- Signed-in learners: 6 synced 40 lessons (avg accuracy 77%).
- Returning learners: 2 people who signed up earlier did 4 lessons (first returners after four checks with none).
- Traffic (PostHog): 91 people on fifths.io (Google 52, direct 15, DuckDuckGo 9, ChatGPT 6, Bing 6), 22 in the app, 13 arrived straight into a lesson. 20 started a lesson, 14 finished one; 56 lessons completed. Top pages: /blog/apps-to-sing-in-tune/ 28, circle-of-fifths tool 19, home 12, best-ear-training-apps 11. 16 people used a free tool.
- Plans and purchases: 2 saw the plans, no checkouts, no purchases.
- Worst quits: Stable or Unstable (4 of 10 finished, 5 quits by 2 people; 54% accuracy, still guessing), Find Home (4 of 8), Major Pentachord (0 of 5, 1 person), Match the Pitch 13 of 19. Singing skips/leaves had plenty of voice but ~250–320 cents off: the singing, not the mic.
- Reminder emails: "Reminder: missed a day" now shows 4 sends (workflows edited ~01:18 UTC 30 Nov; 16:00 run today). Fixed.
- Sentry: no unresolved issues active in the window.

## 2026-12-01 ~19:40 UTC (window since 2026-11-30 16:30 UTC, ~27 h)

- Sign-ups (Supabase): 5 accounts, all confirmed (3 email, 2 Google; first email sign-ups since the sign-in code change, all worked). 80 accounts in total. One email learner did 34 lessons on day one.
- Signed-in learners: 8 synced 79 lessons (avg accuracy 72%).
- Returning learners: 3 people (signed up 28–29 Nov) did 18 lessons. Second check in a row with returners.
- Traffic (PostHog): 137 people on fifths.io (Google 50, direct 42, ChatGPT 21, Bing 11, DuckDuckGo 8), 36 in the app, 16 arrived straight into a lesson. 30 started a lesson, 17 finished one; 99 lessons completed. Top pages: apps-to-sing-in-tune 29, circle-of-fifths tool 23, home 23, interval ear trainer 14. 27 used a free tool.
- Plans and purchases: 5 saw the plans, no checkouts, no purchases.
- Reminder emails: "missed a day" at 8 sends total, 2 opens, 1 click.
- Worst quits: Match the Pitch (9 of 27 finished, 7 quits by 5 people), All Melodic Intervals Ascending (one learner, 7 runs at 22%, 4 quits: skipped ahead), Harmonic 4ths & 5ths (old, 4 of 10), Stable or Unstable (8 of 11, 59%). Consonance 25 of 26.
- Singing: 4 people hit mic_failed (28 times), almost all NotAllowedError (permission refused or blocked); one iOS 16 learner retried 13 times. Those who got the mic matched fine.
- Sentry: new FIFTHS-WEB-25 "React is not defined" on /tools/interval-ear-trainer/ (Edge on Windows, 2 events): the React script from unpkg didn't load. A Samsung Internet visitor also got no tool events there. Others used the tool fine.
- Deployed after this check (2026-12-01 ~17:00 UTC, tags deploy/app|site/2026-12-01-62863c9):
  - Free tools load React, ReactDOM and Tone from fifths.io/vendor/, not unpkg. Check: FIFTHS-WEB-25 ("React is not defined") gone; no tool page without tool_* events from Edge or Samsung Internet.
  - A refused mic offers "ask again" (reopens the lesson so the browser asks) or, when the site is blocked, steps for that browser. Check: `mic_ask_again` (with `denial`), and whether those people then reach a `sing_attempt` matched; fewer repeat `mic_failed` from one person.
  - Match the Pitch coaching: starts on the hummed note (`voiceNote` setting), live "about 2 semitones high — slide down", note replays after 4 s of singing off (max 4), headphones mode with a speaker check, result line "in tune — 12¢ sharp" / "you were about 2 semitones low", personal allowance 100 → 80 → 65 → lesson (50–55¢). Check: Match the Pitch finish rate (baseline 30 days to 1 Dec: 40 of 76 singing-link arrivals finished a singing lesson, 41 of 59 via the path; 9 of 27 starts finished in the 1 Dec window); `sing_attempt` median_abs_cents and tolerance_cents for skipped vs matched; `sing_allowance_changed` (tighter vs looser); `sing_headphones` (why: tapped vs speaker; many "speaker" means the check is too eager).
  - Not yet checked on a real iPhone (replay and headphones mode). Ask the owner.

## 2026-12-02 ~21:45 UTC (window since 2026-12-01 19:40 UTC, ~26 h)

- Sign-ups (Supabase): 5, all Google, all confirmed; two did 34 and 39 lessons on day one. 85 accounts in total.
- Signed-in learners: 9 synced 112 lessons (avg accuracy 71%). Returning: 4 learners (signed up 28–30 Nov) did 18 lessons. Supabase shows 4 returning learners on each of 30 Nov, 1 and 2 Dec, against 0–3 a day before the reminder emails began (30 Nov). "Missed a day" emails: 13 sent, 3 opened, 2 clicked in total.
- Traffic (PostHog): 135 people on fifths.io, 33 in the app, 14 straight into a lesson; 22 started a lesson, 14 finished; 118 lessons finished.
- Plans and purchases: 1 saw the plans, no checkouts, no purchases.
- Growth: finished weeks unchanged (23 Nov week: 60 new learners; its came-back figure completes 7 Dec). This week so far (Mon–Wed): 29 new learners, 12 confirmed sign-ups, and 5 learners with a habit (2+ days), already the most of any week (1–3 before). Last 7 finished days against the 7 before: new learners 68 vs 31 (PostHog, partly the 25 Nov tracking move), sign-ups 33 vs 18 (Supabase; both windows after the 15 Nov wall change; 28 Nov holds 3 of the owner's test accounts).
- Singing coaching, first full day: Match the Pitch 8 of 15 starts finished (was 9 of 27), 4 quits by 3 people, 3 of them a mic problem. 46 notes matched by 9 people (allowance averaged 85¢); 11 learners' allowance tightened (to 80¢ or 65¢), none widened. Headphones mode unused. One "ask again" (Chrome). Stable or Unstable 62% over 25 runs (was 52%).
- Worst quits (7 days): Higher or Lower (23 quits, 16 people), Match the Pitch (17, 13; mostly before the release), Stable or Unstable (12, 7), Harmonic 4ths & 5ths (11, 10).
- Sentry: new FIFTHS-WEB-26, one "Failed to fetch" to Supabase on /practice (release 62863c9): a network drop. FIFTHS-WEB-25 (tools) hasn't recurred since the 1 Dec site deploy.
- Dashboard refreshed (all 11 datasets).

## 2026-12-03 ~20:09 UTC (window since 2026-12-02 21:45 UTC, ~22 h)

- Sign-ups (Supabase): 4, all confirmed (3 Google, 1 email); 89 accounts in total.
- Signed-in learners: 9 synced 48 lessons (avg accuracy 76%). Returning: 6 learners did 30 lessons, the most yet. Returning learners per day: 4, 4, 5, 5 from 30 Nov to 3 Dec. "Missed a day" emails: 18 sent, 4 opened, 3 clicked in total.
- Traffic (PostHog): 84 people on fifths.io (top pages: Circle of Fifths tool 20, home 12, apps-to-sing-in-tune 9), 23 in the app, 9 straight into a lesson; 16 started a lesson, 10 finished; 49 lessons finished; 21 used a free tool.
- Plans and purchases: 1 saw the plans, no checkouts, no purchases.
- Growth: week of 30 Nov so far (Mon–Thu): 34 new learners, 16 confirmed sign-ups, 6 habit learners (the most of any week; 2–3 before). Last 7×24 h against the 7×24 h before: finished a lesson 71 vs 36, site visitors 632 vs 417, sign-ups 35 vs 18 (both inflated by the 25 Nov tracking move and 15 Nov wall move respectively). 23 Nov cohort: 6 of 60 came back within 7 days (completes 7 Dec).
- Silent-switch fix (live 3 Dec 00:39 UTC), first 19 h: no iPhone started Higher or Lower; one iPhone learner finished Harmonic 4ths & 5ths several times (sound plays). Higher or Lower overall: 3 finished, 0 quits. iPhone mic failures since: 3 NotAllowedError from 2 people (one blocked in settings, one "ask again"), the same pattern as before; no iPhone note matched since.
- `no_sound_hint_shown`: 13 times for 4 people, all Windows/Linux computers; 3 of them finished every lesson it showed on (a slow first answer on harder interval lessons, not silence). One Windows Firefox learner quit Stable or Unstable twice after it.
- Worst quits (window): Stable or Unstable 4 (1 person, 7 of 11 finished), Match the Pitch 2 (7 of 20 finished; most of the rest iPhone mic refusals), Beating 2, Consonance 2. Stable or Unstable 59% over 31 runs (7 days).
- Sentry: new FIFTHS-WEB-27, one "Failed to fetch" to Supabase on /path (a network drop, like WEB-26). Nothing from the new release.
- Dashboard refreshed (all 11 datasets).

## 2026-12-06 ~16:36 UTC (window since 2026-12-03 20:09 UTC, ~68 h)

- Sign-ups (Supabase): 18, all confirmed (16 Google, 2 email); 107 accounts in total. 5 Dec had 10, the most in a day.
- Signed-in learners: 22 synced 243 lessons (avg accuracy 76%). Returning: 5 learners did 97 lessons. Returning learners per day, 30 Nov to 5 Dec: 4, 4, 5, 5, 4, 4 (flat while sign-ups grow). "Missed a day" emails: 41 sent, 13 opened, 5 clicked in total.
- Traffic (PostHog): 310 people on fifths.io (apps-to-sing-in-tune 84, Circle of Fifths tool 55, best-ear-training-apps 37, home 36), 74 in the app, 46 straight into a lesson (28 of them from apps-to-sing-in-tune into Match the Pitch); 63 started a lesson, 42 finished; 273 lessons finished; 36 used a free tool.
- Plans and purchases: 2 saw the plans, no checkouts, no purchases.
- Growth: week of 30 Nov (ends tonight): 71 new learners (60 the week before), 34 confirmed sign-ups (27, which includes some owner test accounts on 28 Nov), activation 53% (49%), 8 habit learners (2). 23 Nov cohort: 6 of 60 came back within 7 days (completes tonight); nobody from it in week 2 so far. Last 7×24 h against the 7 before (Supabase): learners 40 vs 24, lessons 523 vs 261, sign-ups 36 vs 28.
- Sign-in wall, 30 days: 54 met it, 16 signed up, 12 kept going, 26 left (3 Dec: 39, 9, 11, 19).
- Silent-switch fix (live 3 Dec 00:39 UTC), Higher or Lower on iPhone: 5 started, 1 quit (3 times, once with nothing answered). 14 days before: 23 started, 12 quit, 9 quits with nothing answered. iPhone learners matched 159 Match the Pitch notes (13 people), so the mic works in the app.
- Correction: earlier notes called the 14 unanswered quits "mostly iPhone"; 9 were on iPhone, 5 elsewhere. The 3 Dec entry's "most of the rest iPhone mic refusals" for Match the Pitch isn't supported either (3 failures by 2 people).
- Find Home is the new worst quit: 17 of 34 finished, 12 quits by 6 people (11 on iPhone); 6 quits in the 7 days before. Questions left on iPhone had ~15 s of singing, 2–3 semitones off: heard, but lost.
- Other quits (window): Match the Pitch 44 of 84 finished, 11 quits by 8; Harmonic 4ths & 5ths 6 by 1; Stable or Unstable 5 by 5. Reached 80% in 7 days (signed in): Consonance 13 of 26 learners, Stable or Unstable 9 of 18, Harmonic 4ths & 5ths 1 of 6.
- `no_sound_hint_shown`: 54 times for 17 people, mostly past the first lesson. The fix is on branch sound-hint-first-lesson, not deployed.
- Mic failures: 9 people. 2 used "ask again": one then sang, one tapped it 7 times without getting the mic (Chrome on Android).
- Sentry: FIFTHS-WEB-29 (vocal range tool, iPhone): "AudioSession category is not compatible with audio capture", 1 person, 4 tries, straight after a lesson in the app. Likely a side effect of the silent-switch fix: the app leaves Safari in playback mode and the tool doesn't ask for play-and-record. FIFTHS-WEB-28 and 2A: single network drops to Supabase.
- Dashboard refreshed (all 11 datasets).
- Follow-up, 21:15 UTC the same day (quick look, dashboard not refreshed; **the next check's window still starts at 16:36 UTC**):
  - 16:36–21:15: 2 sign-ups, both confirmed (109 accounts); 4 signed-in learners synced 39 lessons, 2 of them returning (24 lessons). 18 people on fifths.io (39 in the same hours on 5 Dec), 9 in the app (15), 6 finished a lesson (9). No plans viewed.
  - Sentry, every event in the last 48 h including archived: 13 events, nothing new since 14:32 UTC. 7 mic refused, 3 mic silent, 2 WEB-29, 1 WEB-2A. 13 more reports were dropped by the SDK's own processing, which matches the repeats PostHog has and Sentry doesn't (25 mic failures against 12); 1 was lost to a network error (6 Dec 11:00 UTC hour, content unknown).
  - Supabase "Load failed"/"Failed to fetch" (WEB-1X, 26, 27, 28, 2A): connection drops. Progress stays on the device and is sent on the next save or visit, so none is lost.
  - Silent mic on iPhone, people: 2 of 17 since the silent-switch fix, 4 of 36 before (from 15 Nov): no worse.
  - Found: cancelling Google sign-in returns `access_denied`, which `getLandingAuthError` treats as a used email link, so the learner sees the "link already used" sheet. Seen twice for one learner on 5 Dec, who then signed up. Not fixed.

## 2026-12-13 ~16:39 UTC (window since 2026-12-06 16:36 UTC, 7 days)

- No deploys in the window: the app is still e2332f5 (3 Dec), the site 62863c9 (1 Dec).
- Sign-ups (Supabase): 32, all confirmed (36 the 7 days before); 139 accounts (134 confirmed). Signed-in learners: 40 synced 431 lessons (41 and 525 before). Returning learners: 9 (6 before); a day, 7–12 Dec: 3, 4, 5, 3, 5, 6.
- Traffic (PostHog, 7×24 h against the 7×24 h before): 673 people on fifths.io (709), 165 in the app (160), 87 finished a lesson (81), 481 lessons finished (590). Sources: direct 237, Google 229, ChatGPT 68, DuckDuckGo 41, Bing 37. Landing: apps-to-sing-in-tune 148 (50 opened the app), Circle of Fifths tool 124 (7), home 99 (32), best-ear-training-apps 68 (8).
- Plans and purchases: 5 saw the plans; 1 opened checkout (10 Dec, Windows Chrome: home, then the plans, checkout and cancelled within 25 s, no lessons; possibly the owner); 0 purchases. All time: 36 saw the plans, 0 bought.
- Growth (finished weeks): new learners 26, 23, 60, 76 for the weeks of 9 Nov to 30 Nov (43% a week compounded over three); the week of 7 Dec has 73 with 7 hours left, so flat. Confirmed sign-ups 27, 38, then 28 this week. Activation 54% (30 Nov week), 53% (7 Dec so far). Habit learners 2, 10, 8. Retention: 23 Nov cohort 6 of 60 came back within 7 days, 2 in week 2; 30 Nov cohort 7 of 76 (Supabase: 8 of 38 sign-ups). Sign-in wall, 30 days: 91 met it, 32 signed up, 14 kept going, 45 left.
- Where runs end (28 days): Stable or Unstable 17 (11 failed); 13 of 33 runs that reached it in the last 14 days, 4 of 16 in the 14 before; 0 of 10 settled came back within 7 days. Match the Pitch 16 (7 of 11 came back), Find Home 9, Consonance 7, Harmonic 4ths & 5ths 7, Step Up 7.
- Quits (7 days): Higher or Lower 13 by 10 (iPhone 8 by 5; all 5 finished other lessons, so sound plays: dropped from the watch list), Harmonic 4ths & 5ths 11 by 10 (23 of 45 finished, 59%), Stable or Unstable 11 by 6 (27 of 37, 64%), Match the Pitch 10 by 9 (77 of 133), Find Home 5 by 5 (21 of 41).
- `no_sound_hint_shown`: 98 times for 34 people (branch sound-hint-first-lesson still not deployed). Mic: 10 people refused or blocked it, 5 tapped "ask again" (1 then sang); 7 heard nothing at some point, 6 of whom matched notes anyway.
- Sentry (7 days): only Supabase connection drops (WEB-28 3 events, WEB-2A recurred, new WEB-2B), plus archived mic refusals (15 by 8) and silent mics (9 by 9). WEB-29 (vocal range tool) not seen again.
- Dashboard refreshed (local file, all datasets).

## 2026-12-17 ~04:45 UTC (window since 2026-12-13 16:39 UTC, ~3.5 days)

- No deploys in the window after 13 Dec (app 9ea7671 live since 13 Dec 20:48 UTC: question traces with timing, Stable or Unstable steps, harmonic 4ths/5ths steps; site a137655).
- Sign-ups (Supabase): 9, 7 confirmed; 148 accounts. Signed-in learners: 10 synced 140 lessons (79%). Returning: 4 learners, 29 lessons; a day 14–16 Dec: 1, 4, 2.
- Traffic (PostHog, window vs the 3.5 days before): 321 people on fifths.io (329), 80 in the app (78), 40 finished a lesson (45), 176 lessons finished (232), 7 confirmed sign-ups (13). Plans 3, checkouts 0, purchases 0.
- Question traces: 1,279 in PostHog from 46 people, 1,296 rows in Supabase from 10 signed-in learners; 0 music-check mismatches; no question_trace_mismatch in Sentry.
- Stable or Unstable (steps): 5 people started, 6 of 7 finished attempts passed, all reached step 3 (before: 12 of 32 passed first try). Step 3 accuracy: 1 7/7, 2 5/8, 7 6/9.
- Harmonic 4ths & 5ths (steps): 4 people, 1 passed; one learner did most of it: step 1 ~78%, step 2 29–50%, 10 steps up and 7 down.
- Lesson links: apps-to-sing-in-tune still the main one (25 deep-link starts, 16 finished a lesson). Circle of Fifths prompt shown to 25, 2 clicked, 0 finished. The Interval Ear Trainer's round-end button still starts the harmonic lesson (missed on 13 Dec).
- BUG found in traces: all 11 sing-a-tune lessons (voice_step_up … voice_scale_minor) play a scale primer in a random key, then ask for the tune in C major (sequenceKeyRoot 'C'), e.g. D major scale then sing C4–D4–C4. One learner skipped 19 of 22 Step Up questions; Step Up 25% this window.
- Real-learner fact sheet (one learner, 92 questions): in All Seven Notes, 5 called unstable 6/9 and 2 called stable 6/9; Is It the Tonic: all 4 non-tonic notes in D# major called tonic.
- Sentry: nothing new (one Supabase connection drop, archived mic refusals 24 events/11 people).
- Dashboard not refreshed this check.

## 2026-12-17 ~15:08 UTC (window since 2026-12-17 04:45 UTC, ~10 h, mostly US night)

- Deploy in the window: app ddafb9d at 05:13 UTC (sung tunes and minor lessons in the primer's key, interval notes in the key).
- Sign-ups (Supabase): 3, all confirmed, all iPhone; 151 accounts. Each did the first four foundation lessons (two also Match the Pitch), 05:10–07:52 UTC. Signed-in learners: 4 synced 25 lessons (72%). Returning: 1 learner (signed up 21 Nov), 8 lessons, 5 of them Pentachord (Major) at 10%: mostly skipped, quit 10 times. Nothing synced after 07:52 UTC.
- Traffic (PostHog): 48 on fifths.io (Google into apps-to-sing-in-tune 7+, DuckDuckGo into Circle of Fifths 4), 12 in the app, 3 deep links, 4 finished a lesson (20 lessons). Plans 2, one checkout opened (Mac Chrome at 05:12 UTC, a minute before the deploy, no lessons: probably the owner), 0 purchases.
- Traces: 164 in PostHog, 204 rows in Supabase; 0 music-check mismatches. Sung tunes now in the primer's key (A, F, G major seen). They still move up a degree per question, so some start off the tonic (G major: C–D–E–F#–G); by design, not the deploy.
- Last 7×24 h vs the 7 before: Supabase sign-ups 24 vs 39, learners 33 vs 43, returning learners 12 vs 6; PostHog finished a lesson 85 vs 88, site 642 vs 719.
- Growth (finished weeks): new learners 23, 60, 76, 76 (weeks of 16 Nov–7 Dec): flat last week; confirmed sign-ups 16, 27, 38, 28. Activation 54% both weeks. Habit 2, 10, 8. Retention: 30 Nov cohort 7 of 76 back within 7 days, 4 in week 2 (best week 2 yet); Supabase 8 of 38. Wall (30 days): 106 met, 34 signed up, 16 kept going, 56 left.
- Sentry: new FIFTHS-WEB-2C "Invalid Refresh Token: Already Used", 1 event, 1 person, /path, 09:18 UTC.
- Dashboard refreshed (all datasets; the 04:45 check's row added to checks.json too).

## 2026-12-18 ~17:10 UTC (window since 2026-12-17 15:08 UTC, ~26 h)

- Deploy in the window: app and site 8982b43 at 18:43 UTC 17 Dec (sung tunes start on home, harder Up the Scale lessons later; no key before the major-or-minor-third lessons; tool and post lesson buttons). Live bundle index-C7rdDVlF.js matches the tag.
- Sign-ups (Supabase): 8, 7 confirmed (2 Android, 2 Linux, 2 Mac, 1 iPhone); 159 accounts. Signed-in learners: 11 synced 53 lessons (77%). Returning: 4 learners, 23 lessons.
- Traffic (PostHog): 98 on fifths.io, 29 in the app, 17 deep links (apps-to-sing-in-tune 19 of 27 starts), 16 finished a lesson (52 lessons). Plans 0, checkouts 0, purchases 0.
- Last 7×24 h vs the 7 before: Supabase sign-ups 27 vs 39, learners 34 vs 43, returning learners 11 vs 6; PostHog finished a lesson 82 vs 92, lessons 364 vs 546, site 626 vs 701.
- Growth (finished weeks): new learners 60, 76, 76 (23 Nov–7 Dec), week of 14 Dec 48 after 4.7 days: flat. Confirmed sign-ups (Supabase) 27, 38, 28. Activation 54%, 53%. Habit 2, 10, 8. Retention: 7 Dec cohort 5 of 76 back within 7 days (7%), 30 Nov cohort 7 of 76 with 4 in week 2. Wall (30 days): 109 met, 34 signed up, 17 kept going, 58 left.
- Traces: 441 in PostHog from 21 people, 475 rows in Supabase; 0 music-check mismatches. Pentachord (Major) after the deploy: every tune starts on home in the primer's key (sung an octave below the primer, down to B2/F#2). One Mac learner restarted it 6 times in 10 min, 42%, singing 100–160 cents off.
- All Seven Notes (ton_stable_unstable_all): 6 called right 27%, 5 40% (3 people); 62% average over 22 runs in 7 days.
- Tool buttons now live: Interval Ear Trainer sent 3 people into lessons, Circle of Fifths 2 into Tonic Triads.
- Sentry: new FIFTHS-WEB-2E (browser extension, runtime.sendMessage, 1 event) and WEB-2D (Supabase fetch failed, 1 event). Nothing from the app's code.
- Dashboard refreshed (all datasets).
