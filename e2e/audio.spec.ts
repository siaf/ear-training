import { test, expect, holdSamples, openApp, sounds } from './fixtures';

// These drive the real audio engine in a real browser. Browsers keep audio suspended
// until a real click, and suspended audio's clock stands still, which hides timing
// bugs. So start it from a click, as the app does.
async function openEngine(page: import('@playwright/test').Page) {
  await openApp(page);
  await page.evaluate(async () => {
    const { audioEngine } = await import('/src/audioEngine.ts');
    const button = document.createElement('button');
    button.id = 'start-audio';
    button.style.cssText = 'position:fixed;top:0;left:0;z-index:99999';
    button.textContent = 'start audio';
    button.onclick = () => audioEngine.initialize().then(() => (button.dataset.running = 'yes'));
    document.body.append(button);
  });
  await page.click('#start-audio');
  await page.waitForSelector('#start-audio[data-running=yes]', { state: 'attached' });
}

for (const instrument of ['piano', 'guitar', 'violin', 'cello']) {
  test(`${instrument} still makes sound while its samples download`, async ({ page }) => {
    await holdSamples(page);
    await openEngine(page);
    await page.evaluate(async (type) => {
      const { audioEngine } = await import('/src/audioEngine.ts');
      audioEngine.setSynthType(type);
      await audioEngine.playNote('D#5', 0.1);
    }, instrument);
    await expect.poll(async () => (await sounds(page)).synth).toBeGreaterThan(0);
  });
}

test('the real instrument takes over once its samples arrive', async ({ page }) => {
  await openEngine(page);
  await page.evaluate(async () => {
    const { audioEngine } = await import('/src/audioEngine.ts');
    audioEngine.setSynthType('guitar');
  });
  await expect
    .poll(async () => {
      await page.evaluate(async () => {
        const { audioEngine } = await import('/src/audioEngine.ts');
        await audioEngine.playNote('C4', 0.05);
      });
      return (await sounds(page)).sample;
    })
    .toBeGreaterThan(0);
});

test('a failed sample download leaves the synth playing', async ({ page }) => {
  await page.route(/\.mp3$/, (route) => route.abort());
  await openEngine(page);
  await page.evaluate(async () => {
    const { audioEngine } = await import('/src/audioEngine.ts');
    audioEngine.setSynthType('violin');
    await audioEngine.playSequence(['C4', 'E4'], 0.05, 0.01);
  });
  await expect.poll(async () => (await sounds(page)).synth).toBeGreaterThan(0);
});

test('stopping works while samples download', async ({ page }) => {
  await holdSamples(page);
  await openEngine(page);
  await page.evaluate(async () => {
    const { audioEngine } = await import('/src/audioEngine.ts');
    audioEngine.setSynthType('guitar');
    await audioEngine.playNote('C4', 1);
    audioEngine.stopAll();
  });
});

// Tone only throws if the replay lands in a gap between notes, so try many moments.
test('replaying a rhythm mid-pattern starts it again', async ({ page }) => {
  await openEngine(page);
  await page.evaluate(async () => {
    const { audioEngine } = await import('/src/audioEngine.ts');
    const beats = [0, 0.5, 1, 1.5, 2, 2.5, 3];
    for (const wait of [130, 170, 210, 250, 290, 330, 370, 410]) {
      await audioEngine.playRhythmOnsets(beats, 100, [0]);
      await new Promise((r) => setTimeout(r, wait));
    }
  });
});

// Every sing-back exercise starts on the note just played. If the mic listens while that
// note is still ringing, our own sound counts as the singer's first note.
test('the mic waits for a piano note to stop ringing, not just for it to end', async ({ page }) => {
  await openEngine(page);
  await page.evaluate(async () => {
    const { audioEngine } = await import('/src/audioEngine.ts');
    audioEngine.setSynthType('piano');
  });
  // Wait for the real piano (release 1s), not the stand-in synth used while it downloads.
  await expect
    .poll(async () => {
      await page.evaluate(async () => {
        const { audioEngine } = await import('/src/audioEngine.ts');
        await audioEngine.playNote('C4', 0.05);
      });
      return (await sounds(page)).sample;
    })
    .toBeGreaterThan(0);

  const state = await page.evaluate(async () => {
    const { audioEngine } = await import('/src/audioEngine.ts');
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    while (audioEngine.isMicBlocked()) await wait(50);
    await audioEngine.playNote('C4', 0.3);
    await wait(900); // the note ended 0.6s ago, but the piano is still ringing
    const ringing = { playing: audioEngine.isPlaybackActive(), micBlocked: audioEngine.isMicBlocked() };
    await wait(1000);
    return { ringing, later: audioEngine.isMicBlocked() };
  });
  expect(state.ringing).toEqual({ playing: false, micBlocked: true });
  expect(state.later).toBe(false);
});

// "Next" or a tap on another sound after a wrong answer cuts what's playing (cutPlayback):
// the notes sounding fade, and notes already handed to the instrument for later never start.
// A synth (PolySynth) keeps those on timers of Tone's own that releaseAll doesn't reach, so
// they used to play over the next question; a sampler's start silent and are stopped.
for (const instrument of ['sine', 'piano'] as const) {
  test(`a cut silences the note sounding and the one queued after it (${instrument})`, async ({ page }) => {
    // A level meter on everything going to the speakers (the fixture then mutes it).
    await page.addInitScript(() => {
      const w = window as unknown as { __meter?: AnalyserNode };
      const connect = AudioNode.prototype.connect as (this: AudioNode, ...args: unknown[]) => unknown;
      AudioNode.prototype.connect = function (this: AudioNode, target: unknown, ...rest: unknown[]) {
        if (target instanceof AudioDestinationNode && this !== w.__meter) {
          if (!w.__meter) {
            w.__meter = target.context.createAnalyser();
            w.__meter.fftSize = 2048;
            connect.call(w.__meter, target);
          }
          connect.call(this, w.__meter);
        }
        return connect.call(this, target, ...rest);
      } as typeof AudioNode.prototype.connect;
    });
    await openEngine(page);
    await page.evaluate(async (type) => {
      const { audioEngine } = await import('/src/audioEngine.ts');
      audioEngine.setSynthType(type);
    }, instrument);
    if (instrument === 'piano') {
      // Wait for the samples, so the piano plays rather than the synth standing in for it.
      await expect.poll(async () => {
        await page.evaluate(async () => { (await import('/src/audioEngine.ts')).audioEngine.playNote('C4', 0.05); });
        return (await sounds(page)).sample;
      }).toBeGreaterThan(0);
    }
    await page.waitForTimeout(2500); // quiet
    const r = await page.evaluate(async () => {
      const { audioEngine } = await import('/src/audioEngine.ts');
      const w = window as unknown as { __meter: AnalyserNode; __sounds: { synth: number; sample: number } };
      const buf = new Float32Array(w.__meter.fftSize);
      const levels: { t: number; peak: number }[] = [];
      const id = window.setInterval(() => {
        w.__meter.getFloatTimeDomainData(buf);
        levels.push({ t: performance.now(), peak: Math.max(...buf.map(Math.abs)) });
      }, 15);
      await audioEngine.playInterval('C', 'perfect_5th', 'ascending', 'melodic'); // the 5th 0.5 s after C
      await new Promise((r) => setTimeout(r, 250));
      const cutAt = performance.now();
      audioEngine.cutPlayback();
      const count = () => w.__sounds.synth + w.__sounds.sample;
      const atCut = count();
      await new Promise((r) => setTimeout(r, 1300));
      window.clearInterval(id);
      const peak = (from: number, to: number) => Math.max(0, ...levels.filter((l) => l.t >= cutAt + from && l.t < cutAt + to).map((l) => l.peak));
      // Before the cut, C sounding; from 0.3 s after it (look-ahead, fade and the meter's
      // 46 ms window), nothing: the 5th was due at 0.25 s and C would ring on for 2 s.
      return { before: peak(-200, 0), after: peak(300, 1300), laterStarts: count() - atCut };
    });
    expect(r.before).toBeGreaterThan(0.02);
    expect(r.after).toBeLessThan(0.002);
    expect(r.laterStarts).toBe(0);
  });
}
