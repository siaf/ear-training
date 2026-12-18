/**
 * Chord progressions voiced the way a pianist plays them: the root in the bass, and three
 * upper notes that each move to the nearest note of the next chord. Cadences used to build
 * every chord in root position from octave 4, so the chords jumped around by key: in G, the
 * I chord on G4 and the IV chord on C4, a fifth below (Find Home, Is It the Tonic? and the
 * cadence lessons). Pitch classes are unchanged, so the music check reads them the same.
 */

/** The first upper voicing's root goes here (G3 to F#4), so the chords sit around E4. */
const FIRST_ROOT_LOW = 55;
/** Upper voices start between E3 and G4. */
const UPPER_LOW = 52;
const UPPER_HIGH = 67;
/** The bass, between E2 and G3, moving as little as it can. */
const BASS_LOW = 40;
const BASS_HIGH = 55;

/** Each chord as its pitch classes, root first. Returns MIDI notes, bass first, then upper voices low to high. */
export function voiceLead(chords: number[][]): number[][] {
  let upper: number[] | null = null;
  let bass: number | null = null;
  return chords.map((pcs) => {
    const root = ((pcs[0] % 12) + 12) % 12;
    if (upper === null) {
      const r = FIRST_ROOT_LOW + ((root - FIRST_ROOT_LOW % 12 + 12) % 12);
      upper = closeVoicing(pcs, r);
    } else {
      upper = nearestVoicing(pcs, upper);
    }
    const options: number[] = [];
    for (let m = BASS_LOW; m <= BASS_HIGH; m++) if (m % 12 === root) options.push(m);
    const anchor: number = bass ?? 48; // first bass near C3
    bass = options.reduce((best, m) => (Math.abs(m - anchor) < Math.abs(best - anchor) ? m : best), options[0]);
    return [bass, ...upper];
  });
}

/** The chord's notes stacked upwards from `lowest` (a note of the chord), within an octave. */
function closeVoicing(pcs: number[], lowest: number): number[] {
  const start = pcs.findIndex((p) => ((p - lowest) % 12 + 12) % 12 === 0);
  const order = [...pcs.slice(start), ...pcs.slice(0, start)];
  const out = [lowest];
  for (const p of order.slice(1)) {
    let m = out[out.length - 1] + 1;
    while (((m - p) % 12 + 12) % 12 !== 0) m++;
    out.push(m);
  }
  return out;
}

/** Of the chord's close voicings starting in range, the one whose voices move least from `prev`. */
function nearestVoicing(pcs: number[], prev: number[]): number[] {
  let best: number[] = [];
  let bestCost = Infinity;
  for (let low = UPPER_LOW; low <= UPPER_HIGH; low++) {
    if (!pcs.some((p) => ((p - low) % 12 + 12) % 12 === 0)) continue;
    const v = closeVoicing(pcs, low);
    const cost = v.reduce((sum, m, i) => sum + Math.abs(m - (prev[i] ?? prev[prev.length - 1])), 0);
    if (cost < bestCost) { best = v; bestCost = cost; }
  }
  return best;
}
