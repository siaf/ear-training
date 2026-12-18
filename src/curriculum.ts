import { CurriculumLevel, CurriculumSegment, PathId } from './types';
import { READ_SEGMENTS, READ_TEACHING_ORDER } from './curriculumRead';
import { GUITAR_SEGMENTS, GUITAR_TEACHING_ORDER } from './curriculumGuitar';
import { RHYTHM_SEGMENTS, RHYTHM_TEACHING_ORDER } from './curriculumRhythm';
import { THEORY_SEGMENTS, THEORY_TEACHING_ORDER } from './curriculumTheory';
import { HISTORY_SEGMENTS, HISTORY_TEACHING_ORDER } from './curriculumHistory';
import { visualLabel } from './notation/questions';

// Organized curriculum with segments
export const CURRICULUM_SEGMENTS: CurriculumSegment[] = [
  // 1. FOUNDATIONS — raw ear, sing-back primitives
  {
    id: 'foundations',
    name: 'Foundations',
    description: 'Train the raw ear — same/different, beating, consonance',
    icon: '🎧',
    color: 'emerald',
    levels: [
      {
        id: 'found_higher_lower',
        name: 'Higher or Lower',
        type: 'acoustic',
        acousticKind: 'higher_lower',
        items: ['higher', 'lower'],
        unlockRequirement: 85,
        description: 'Hear two notes and tell which is higher',
        segmentId: 'foundations',
        intro: [
          {
            idea: "Welcome. We're going to start at the ground floor.",
            purpose: "Every musician needs one reflex: hearing pitch move. Up or down. That's it — and we'll build everything else on top of it.",
            expectation: "Short rounds. Low stakes. Just listen and answer.",
          },
          {
            idea: 'Pitch goes up, pitch goes down.',
            purpose: "Your ear already knows — naming the direction makes the knowledge conscious, and consciousness is what you can use later.",
            expectation: "Two notes play. Tap higher or lower for the second one.",
          },
        ],
      },
      {
        id: 'found_same_diff',
        name: 'Same or Different',
        type: 'acoustic',
        acousticKind: 'same_diff',
        items: ['same', 'different'],
        unlockRequirement: 85,
        description: 'Detect when two notes are the same pitch',
        segmentId: 'foundations',
      },
      {
        id: 'found_beating',
        name: 'In Tune or Beating',
        type: 'acoustic',
        acousticKind: 'beating',
        items: ['in_tune', 'beating'],
        unlockRequirement: 80,
        description: 'Hear the pulsing between two slightly detuned notes',
        segmentId: 'foundations',
        prerequisites: ['found_same_diff'],
      },
      {
        id: 'found_consonance',
        name: 'Smooth or Rough',
        type: 'acoustic',
        acousticKind: 'consonance',
        items: ['smooth', 'rough'],
        unlockRequirement: 75,
        description: 'Distinguish consonant and dissonant intervals by feel',
        segmentId: 'foundations',
        prerequisites: ['found_same_diff'],
      },
    ],
  },

  // 2. VOICE — vocal production curriculum: match → resting tone → step → skip → pivot → arpeggio → pentachord → scale.
  // Patterns are sung as sing-sequence drills with shape offsets relative to the start degree. The engine transposes
  // the start degree by sequenceTransposeStep each round (chromatic-style climb in scale steps). See
  // /blog/16-designing-a-voice-section.md for the pedagogical rationale.
  {
    id: 'voice',
    name: 'Voice',
    description: 'Train your voice as the instrument of your ear — match, anchor, embellish, arpeggiate',
    icon: '🎤',
    color: 'rose',
    levels: [
      {
        id: 'voice_match_pitch',
        name: 'Match the Pitch',
        type: 'acoustic',
        acousticKind: 'match_pitch',
        items: ['match'],
        responseModes: ['sing'],
        singAcceptAnyOctave: true,
        singToleranceCents: 50,
        unlockRequirement: 70,
        description: 'Listen, then sing the note back',
        segmentId: 'voice',
        prerequisites: ['found_higher_lower'],
        intro: [
          {
            idea: 'A note plays. You sing it.',
            purpose: "This is the atom of vocal pitch matching — the place every voice teacher starts. Every other Voice lesson is built on top of this single skill.",
            expectation: "Listen to the note, then hold the same pitch with your voice. Don't worry about octave — sing it where it's comfortable. We start on your own note, tell you how far off you are and which way to slide, and play it again if it fades.",
          },
        ],
      },
      {
        id: 'voice_resting_tone',
        name: 'Find Home',
        type: 'acoustic',
        // Plays chords that stop on V, never the answer, in a new key each question.
        // It used to play a note and ask for it back, which gave the answer away.
        acousticKind: 'sing_tonic',
        items: ['match'],
        responseModes: ['sing'],
        singAcceptAnyOctave: true,
        singToleranceCents: 50,
        unlockRequirement: 70,
        description: 'Hear chords that set up a key, then sing its home note',
        segmentId: 'voice',
        prerequisites: ['voice_match_pitch'],
        // Each question sets up its own key, so no scale before each block.
        establishTonality: false,
        intro: [
          {
            idea: "Every key has a home note. Your job: sing it.",
            purpose: "Producing the tonic in a known key is the foundational tonal-singing skill — Edwin Gordon called it the resting tone, and put it before everything else. Singing in tune in a key collapses without it.",
            expectation: "You'll hear a few chords that stop short of home, in a new key each time. Sing the note they want to land on. Any octave counts.",
          },
        ],
      },
      {
        id: 'voice_step_up',
        name: 'Step Up, Step Back',
        type: 'acoustic',
        acousticKind: 'sing_sequence',
        items: ['match'],
        responseModes: ['sing'],
        singAcceptAnyOctave: true,
        singToleranceCents: 55,
        singPerNoteHoldMs: 220,
        sequenceShape: [0, 1, 0],
        sequenceScale: 'major',
        sequenceKeyRoot: 'C',
        unlockRequirement: 70,
        description: 'Sing do-re-do — the smallest melodic motion',
        segmentId: 'voice',
        prerequisites: ['voice_resting_tone'],
        intro: [
          {
            idea: 'Three notes: home, up a step, home.',
            purpose: "Leaving a reference pitch and returning to it is a separate skill from holding it. This is the smallest pattern that exercises both.",
            expectation: "Sing each of the three notes in turn. Every question starts on the home note.",
          },
        ],
      },
      {
        id: 'voice_step_down',
        name: 'Step Down, Step Back',
        type: 'acoustic',
        acousticKind: 'sing_sequence',
        items: ['match'],
        responseModes: ['sing'],
        singAcceptAnyOctave: true,
        singToleranceCents: 55,
        singPerNoteHoldMs: 220,
        sequenceShape: [0, -1, 0],
        sequenceScale: 'major',
        sequenceKeyRoot: 'C',
        unlockRequirement: 70,
        description: 'Sing do-ti-do — the descending mirror of step-up-step-back',
        segmentId: 'voice',
        prerequisites: ['voice_step_up'],
      },
      {
        id: 'voice_skip_third',
        name: 'Skip a Third',
        type: 'acoustic',
        acousticKind: 'sing_sequence',
        items: ['match'],
        responseModes: ['sing'],
        singAcceptAnyOctave: true,
        singToleranceCents: 55,
        singPerNoteHoldMs: 220,
        sequenceShape: [0, 2, 0],
        sequenceScale: 'major',
        sequenceKeyRoot: 'C',
        unlockRequirement: 70,
        description: 'Sing do-mi-do — first skip, bypassing a scale step',
        segmentId: 'voice',
        prerequisites: ['voice_step_down'],
        intro: [
          {
            idea: "First leap: jump over a step instead of stepping through it.",
            purpose: "Singing the third without singing the second in between is the move that opens up triadic hearing later. The voice has to commit to the destination, not slide into it.",
            expectation: "Three notes: home, up a third (skipping a step), back home.",
          },
        ],
      },
      {
        id: 'voice_skip_fifth',
        name: 'Skip a Fifth',
        type: 'acoustic',
        acousticKind: 'sing_sequence',
        items: ['match'],
        responseModes: ['sing'],
        singAcceptAnyOctave: true,
        singToleranceCents: 55,
        singPerNoteHoldMs: 220,
        sequenceShape: [0, 4, 0],
        sequenceScale: 'major',
        sequenceKeyRoot: 'C',
        unlockRequirement: 70,
        description: 'Sing do-sol-do — the tonic-to-dominant leap',
        segmentId: 'voice',
        prerequisites: ['voice_skip_third'],
        intro: [
          {
            idea: "Tonic to the fifth — the signature interval of the tonal system.",
            purpose: "Do-sol is the most common harmonic leap in Western music. Singing it accurately and consistently is the gateway to chord-quality hearing.",
            expectation: "Three notes: home, up a fifth, back home.",
          },
        ],
      },
      {
        id: 'voice_pivot_tonic',
        name: 'Sing the Pivot',
        type: 'acoustic',
        acousticKind: 'sing_sequence',
        items: ['match'],
        responseModes: ['sing'],
        singAcceptAnyOctave: true,
        singToleranceCents: 55,
        singPerNoteHoldMs: 220,
        sequenceShape: [0, 1, 0, -1, 0],
        sequenceScale: 'major',
        sequenceKeyRoot: 'C',
        unlockRequirement: 70,
        description: 'Sing do-re-do-ti-do — the classic five-note double-neighbor figure',
        segmentId: 'voice',
        prerequisites: ['voice_skip_fifth'],
        intro: [
          {
            idea: "Five notes: home, up a step, home, down a step, home.",
            purpose: "This shape has at least four names in four traditions — double-neighbor figure, pentachord vocalise, tonal pattern, pentachord exercise. It packs five sub-skills into one short gesture and is the foundation of every classical vocal warm-up.",
            expectation: "Sing each of the five notes in turn. Every question starts on the home note.",
          },
        ],
      },
      {
        id: 'voice_pivot_inverted',
        name: 'Inverted Pivot',
        type: 'acoustic',
        acousticKind: 'sing_sequence',
        items: ['match'],
        responseModes: ['sing'],
        singAcceptAnyOctave: true,
        singToleranceCents: 55,
        singPerNoteHoldMs: 220,
        sequenceShape: [0, -1, 0, 1, 0],
        sequenceScale: 'major',
        sequenceKeyRoot: 'C',
        unlockRequirement: 70,
        description: 'Sing do-ti-do-re-do — the same five notes, lower neighbor first',
        segmentId: 'voice',
        prerequisites: ['voice_pivot_tonic'],
      },
      {
        id: 'voice_arpeggio_triad',
        name: 'Sing the Triad',
        type: 'acoustic',
        acousticKind: 'sing_sequence',
        items: ['match'],
        responseModes: ['sing'],
        singAcceptAnyOctave: true,
        singToleranceCents: 55,
        singPerNoteHoldMs: 220,
        sequenceShape: [0, 2, 4, 2, 0],
        sequenceScale: 'major',
        sequenceKeyRoot: 'C',
        unlockRequirement: 70,
        description: 'Sing do-mi-sol-mi-do — the classical 1-3-5-3-1 arpeggio',
        segmentId: 'voice',
        prerequisites: ['voice_pivot_tonic'],
        intro: [
          {
            idea: "Five notes: the tonic triad spelled out by the voice and back down.",
            purpose: "1-3-5-3-1 is the Vaccai/Concone bread-and-butter vocalise. It's also the bridge from singing pitches to singing chord tones — every harmonic structure starts here.",
            expectation: "Sing the five notes of the triad, ascending and descending.",
          },
        ],
      },
      {
        id: 'voice_pentachord_major',
        name: 'Pentachord (Major)',
        type: 'acoustic',
        acousticKind: 'sing_sequence',
        items: ['match'],
        responseModes: ['sing'],
        singAcceptAnyOctave: true,
        singToleranceCents: 55,
        singPerNoteHoldMs: 200,
        sequenceShape: [0, 1, 2, 3, 4, 3, 2, 1, 0],
        sequenceScale: 'major',
        sequenceKeyRoot: 'C',
        unlockRequirement: 70,
        description: 'Sing 1-2-3-4-5-4-3-2-1 — the lower half of the scale, up and down',
        segmentId: 'voice',
        prerequisites: ['voice_arpeggio_triad'],
        intro: [
          {
            idea: "Nine notes: the lower five degrees of the scale, traversed and returned.",
            purpose: "The classic Italian pentachord vocalise. Stepwise motion across a perfect fifth without leaps — trains smooth voice-leading and sustained breath control.",
            expectation: "Sing each of the nine notes in turn. Every question starts on the home note.",
          },
        ],
      },
      {
        id: 'voice_pentachord_minor',
        name: 'Pentachord (Minor)',
        type: 'acoustic',
        acousticKind: 'sing_sequence',
        items: ['match'],
        responseModes: ['sing'],
        singAcceptAnyOctave: true,
        singToleranceCents: 55,
        singPerNoteHoldMs: 200,
        sequenceShape: [0, 1, 2, 3, 4, 3, 2, 1, 0],
        sequenceScale: 'natural_minor',
        sequenceKeyRoot: 'A',
        unlockRequirement: 70,
        description: 'Same nine-note pentachord shape, in natural minor',
        segmentId: 'voice',
        prerequisites: ['voice_pentachord_major'],
        intro: [
          {
            idea: "Same shape, minor mode.",
            purpose: "First exposure to the lowered third in the voice. The single most important interval distinction for hearing minor mode — and your ear learns it fastest by singing it.",
            expectation: "Sing the same nine-note pattern, but in minor. Notice how the third feels different.",
          },
        ],
      },
      {
        id: 'voice_scale_major',
        name: 'Sing the Scale (Major)',
        type: 'acoustic',
        acousticKind: 'sing_sequence',
        items: ['match'],
        responseModes: ['sing'],
        singAcceptAnyOctave: true,
        singToleranceCents: 55,
        singPerNoteHoldMs: 180,
        sequenceShape: [0, 1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2, 1, 0],
        sequenceScale: 'major',
        sequenceKeyRoot: 'C',
        unlockRequirement: 65,
        description: 'Sing the full major scale, up and down',
        segmentId: 'voice',
        prerequisites: ['voice_pentachord_minor'],
      },
      {
        id: 'voice_scale_minor',
        tier: 'pro',
        name: 'Sing the Scale (Minor)',
        type: 'acoustic',
        acousticKind: 'sing_sequence',
        items: ['match'],
        responseModes: ['sing'],
        singAcceptAnyOctave: true,
        singToleranceCents: 55,
        singPerNoteHoldMs: 180,
        sequenceShape: [0, 1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2, 1, 0],
        sequenceScale: 'natural_minor',
        sequenceKeyRoot: 'A',
        unlockRequirement: 65,
        description: 'Sing the full natural minor scale, up and down',
        segmentId: 'voice',
        prerequisites: ['voice_scale_major'],
      },
      // Harder repeats, later on the path: the tune starts on home, then climbs a degree each
      // question in the same key (sequenceTransposeStep), so its steps change size as it moves.
      // The early lessons above always start on home: a tune starting on the 4th straight after
      // a new key was where learners gave up (Dec 2026).
      {
        id: 'voice_thirds_moving',
        name: 'Thirds Up the Scale',
        type: 'acoustic',
        acousticKind: 'sing_sequence',
        items: ['match'],
        responseModes: ['sing'],
        singAcceptAnyOctave: true,
        singToleranceCents: 55,
        singPerNoteHoldMs: 220,
        sequenceShape: [0, 2, 0],
        sequenceScale: 'major',
        sequenceTransposeStep: 1,
        questionsPerKey: 5,
        maxQuestions: 10,
        unlockRequirement: 70,
        description: 'Sing a third from each note of the scale: some are major, some minor',
        segmentId: 'voice',
        prerequisites: ['voice_skip_third'],
        intro: [
          {
            idea: 'The same skip, starting one note higher each time.',
            purpose: "Do-mi is a major third, but re-fa and mi-sol are minor. Staying in the key while the skip changes size is what singing real melodies asks of you.",
            expectation: "Three notes each question: a note, a third up, back. The first starts on home, then each one starts a note higher. Stay in the key you heard.",
          },
        ],
      },
      {
        id: 'voice_triad_moving',
        name: 'Triads Up the Scale',
        type: 'acoustic',
        acousticKind: 'sing_sequence',
        items: ['match'],
        responseModes: ['sing'],
        singAcceptAnyOctave: true,
        singToleranceCents: 55,
        singPerNoteHoldMs: 220,
        sequenceShape: [0, 2, 4, 2, 0],
        sequenceScale: 'major',
        sequenceTransposeStep: 1,
        questionsPerKey: 5,
        maxQuestions: 10,
        unlockRequirement: 70,
        description: 'Sing the triad on each note of the scale: I, ii, iii, IV and V',
        segmentId: 'voice',
        prerequisites: ['voice_arpeggio_triad'],
        intro: [
          {
            idea: 'The triad you know, built on each note of the scale in turn.',
            purpose: "The chords of a key are its triads on each note: three major and three minor among the first six. Singing them is the surest way to hear which is which.",
            expectation: "Five notes each question, up and back down. The first starts on home, then each one starts a note higher. Some will sound minor: that's the key, not you.",
          },
        ],
      },
      {
        id: 'voice_pentachord_moving',
        name: 'Pentachords Up the Scale',
        type: 'acoustic',
        acousticKind: 'sing_sequence',
        items: ['match'],
        responseModes: ['sing'],
        singAcceptAnyOctave: true,
        singToleranceCents: 55,
        singPerNoteHoldMs: 200,
        sequenceShape: [0, 1, 2, 3, 4, 3, 2, 1, 0],
        sequenceScale: 'major',
        sequenceTransposeStep: 1,
        questionsPerKey: 4,
        maxQuestions: 8,
        unlockRequirement: 70,
        description: 'Sing five steps up and back from each of the first four notes of the scale',
        segmentId: 'voice',
        prerequisites: ['voice_pentachord_major'],
        intro: [
          {
            idea: 'Five steps up and back, starting one note higher each time.',
            purpose: "From each note the half steps fall in new places, so every run has its own shape. Keeping them in the key, not copying the first shape, is the skill.",
            expectation: "Nine notes each question. The first starts on home, then each one starts a note higher.",
          },
        ],
      },
    ],
  },

  // 3. TONALITY — feel the key center; basic cadence ID lives here
  {
    id: 'tonality',
    name: 'Tonality',
    description: 'Feel the key center — find home, sense resolution',
    icon: '🏠',
    color: 'sky',
    levels: [
      {
        // Krumhansl's tonal hierarchy: "is this resolved?" is the more primitive judgment;
        // "is this *the* tonic specifically?" comes after. We teach in that order.
        id: 'ton_stable_unstable',
        name: 'Stable or Unstable',
        type: 'scale_degree',
        context: 'major',
        // Starts with the clearest contrast: home against the notes either side of it.
        // 3, 4, 5 and 6 come in the next lesson. In three steps (src/lib/stabilityRamp.ts):
        // a short tune ending on the note, then the note alone after the home chord, then the
        // note over the chord. A wrong answer plays the note resolving.
        items: ['1', '2', '7'],
        itemGroups: {
          stable: ['1'],
          unstable: ['2', '7'],
        },
        overTonicChord: true,
        stabilityRamp: true,
        detour: 'int_harmonic_5ths_octaves',
        unlockRequirement: 75,
        description: 'Over the home chord, does the note rest or want to move?',
        segmentId: 'tonality',
        prerequisites: ['found_higher_lower'],
        maxQuestions: 12,
        questionsPerKey: 4,
        intro: [
          {
            idea: 'Some notes feel like they want to move. Others feel done.',
            purpose: "This is the deepest ear-training intuition there is. Before you can name a key's tonic, you can feel which notes pull and which rest. We start there.",
            expectation: "You'll hear the scale first, then single notes, each over the home chord.",
          },
          {
            idea: 'Start with home and its two neighbours.',
            purpose: 'A tune that ends on home (1) sounds finished. End it on the note just above (2) or just below (7) and it hangs, leaning back home.',
            expectation: "First short tunes: finished or not? Then just the note, then the note over the home chord. Miss one and you'll hear where the note wanted to go.",
          },
        ],
      },
      {
        id: 'ton_stable_unstable_all',
        name: 'Stable or Unstable: All Seven Notes',
        type: 'scale_degree',
        context: 'major',
        // Every note over the home chord, in three steps that add notes (itemSteps,
        // src/lib/stabilityRamp.ts): 1, 3 and 5 against 4 and 7 (a semitone from a chord note,
        // the two learners hear best), then 2, then 6. Passes only from the last step. No tune
        // steps: a tune ending on 5 (7-6-5) sounds unfinished, though 5 rests over the home
        // chord. Every note sounds in the octave above the chord (clearOfChord): struck on the
        // chord's top note and 5th, 1 and 5 added nothing new and learners got 5 right 41%.
        items: ['1', '2', '3', '4', '5', '6', '7'],
        itemGroups: {
          stable: ['1', '3', '5'],
          unstable: ['2', '4', '6', '7'],
        },
        overTonicChord: true,
        clearOfChord: true,
        itemSteps: [
          { items: ['1', '3', '4', '5', '7'], line: '1, 3 and 5 against 4 and 7' },
          { items: ['1', '2', '3', '4', '5', '7'], line: 'every note but 6' },
          { items: ['1', '2', '3', '4', '5', '6', '7'], line: 'all seven notes' },
        ],
        detour: 'ton_stable_unstable',
        unlockRequirement: 75,
        description: 'All seven notes of the key: which rest and which lean?',
        segmentId: 'tonality',
        prerequisites: ['ton_stable_unstable'],
        maxQuestions: 12,
        questionsPerKey: 4,
        intro: [
          {
            idea: '3 and 5 rest too.',
            purpose: "They're the other two notes of the home chord, so they blend with it just like 1 does. The others lean: 4 down to 3, 6 down to 5, 2 down to 1, 7 up to 1.",
            expectation: 'First 1, 3 and 5 against 4 and 7, the notes a half step from the chord. Then 2 joins in, then 6.',
          },
          {
            idea: '5 is stable, even though it can lead home.',
            purpose: 'In a chord progression 5 often moves to 1, but over the home chord it is part of the chord and sits still. Judge each note against the chord you hear.',
            expectation: "Each note plays over the home chord: does it rest or lean? Miss one and you'll hear the difference.",
          },
        ],
      },
      {
        id: 'ton_is_tonic',
        name: 'Is It the Tonic?',
        type: 'scale_degree',
        context: 'major',
        // Every question plays chords that stop on V (I–IV–ii–V, as Find Home does, where
        // learners sing home 96% right), then one note, in a new key each time: is it home?
        // It used to play a scale every four questions and then lone notes, 1 of them in 7 the
        // tonic, so always pressing "Not Tonic" passed and learners passed 33% (Dec 2026). Now
        // the tonic comes up half the time (balanceGroups), a miss plays the way home, and the
        // drone stays off (it holds the answer).
        items: ['1', '2', '3', '4', '5', '6', '7'],
        itemGroups: {
          tonic: ['1'],
          not_tonic: ['2', '3', '4', '5', '6', '7'],
        },
        afterHalfCadence: true,
        balanceGroups: true,
        noDrone: true,
        primerKind: 'none',
        unlockRequirement: 80,
        description: 'Chords that stop short of home, then a note: is it home?',
        segmentId: 'tonality',
        prerequisites: ['ton_stable_unstable'],
        maxQuestions: 12,
        questionsPerKey: 1,
        intro: [
          {
            idea: 'One note in every key feels like home — the tonic.',
            purpose: "Stable notes (1, 3, 5) all rest, but only one of them is home. Picking it out is the next-step refinement of stable/unstable hearing.",
            expectation: "You'll hear a few chords that stop short of home, then a single note, in a new key each time.",
          },
          {
            idea: 'Your job: is that note home, or somewhere else?',
            purpose: "Honing this one decision — tonic or not — trains the most important anchor your inner ear will ever have.",
            expectation: "Tap tonic or not tonic. Miss one and you'll hear the way home.",
          },
        ],
      },
      {
        id: 'ton_major_minor_key',
        name: 'Major or Minor Key',
        type: 'mode',
        items: ['ionian', 'aeolian'],
        unlockRequirement: 80,
        description: 'Listen to the scale and identify the mode',
        segmentId: 'tonality',
        prerequisites: ['ton_is_tonic'],
        establishTonality: false,
      },
      {
        id: 'ton_cadence_basic',
        name: 'Authentic or Plagal Cadence',
        type: 'cadence',
        items: ['authentic', 'plagal'],
        cadenceMode: 'major',
        unlockRequirement: 75,
        description: 'Hear a four-chord progression — V→I (authentic) or IV→I (plagal)?',
        segmentId: 'tonality',
        prerequisites: ['ton_major_minor_key', 'level_4'],
        intro: [
          {
            idea: 'A cadence is the way a phrase ends — the harmonic punctuation.',
            purpose: "Authentic (V→I) is the period at the end of a sentence. Plagal (IV→I) is the 'amen' at the end of a hymn. Recognizing them is how you hear musical sentences as sentences, not just chord blobs.",
            expectation: "You'll hear four chords. Tap which kind of cadence you heard at the end.",
          },
        ],
      },
    ],
  },

  // 4. PITCH (display: Scale Degrees) — degree recognition + modes
  {
    id: 'pitch',
    name: 'Scale Degrees',
    description: 'Hear notes as positions inside a key — and feel the modes',
    icon: '🎵',
    color: 'purple',
    levels: [
      {
        id: 'scale_degree_major_1',
        name: 'Major Scale Degrees 1-3-5',
        type: 'scale_degree',
        items: ['1', '3', '5'],
        context: 'major',
        unlockRequirement: 80,
        description: 'Identify the tonic triad notes (1, 3, 5) in a major scale',
        segmentId: 'pitch',
        prerequisites: ['ton_is_tonic'],
        // Cadence then scale: Krumhansl tonal-hierarchy says the cadence locks the key
        // faster than a scale alone. Pair establishes both function (cadence) and contour (scale).
        primerKind: 'cadence_then_scale',
        intro: [
          {
            idea: 'Every note in a key has a number — 1 through 7.',
            purpose: "Numbers let you talk about a melody without a key: 'the 3rd', 'up to the 5th'. Once your ear names them, you can transpose on the fly.",
            expectation: "We'll start with just three: 1, 3, 5 — the notes of the home chord.",
          },
          {
            idea: "1, 3, 5 is the tonic triad — the spine of any major key.",
            purpose: "If you can hear these three in context, you already have most of 'doh-mi-sol' — the scaffolding under every melody you know.",
            expectation: "Scale plays, then one of those three notes. Tap which degree.",
          },
        ],
      },
      {
        id: 'scale_degree_major_2',
        name: 'Major Scale Degrees 1-5',
        type: 'scale_degree',
        items: ['1', '2', '3', '4', '5'],
        context: 'major',
        unlockRequirement: 75,
        description: 'Identify scale degrees 1-5 in a major scale',
        segmentId: 'pitch',
        prerequisites: ['scale_degree_major_1'],
        primerKind: 'cadence_then_scale',
      },
      {
        id: 'scale_degree_major_full',
        name: 'All Major Scale Degrees',
        type: 'scale_degree',
        items: ['1', '2', '3', '4', '5', '6', '7'],
        context: 'major',
        unlockRequirement: 75,
        description: 'Identify all 7 scale degrees in a major scale',
        segmentId: 'pitch',
        prerequisites: ['scale_degree_major_2'],
        primerKind: 'cadence_then_scale',
      },
      {
        id: 'scale_degree_minor',
        name: 'Natural Minor Scale Degrees',
        type: 'scale_degree',
        items: ['1', '2', '3', '4', '5', '6', '7'],
        context: 'natural_minor',
        unlockRequirement: 75,
        description: 'Identify all 7 scale degrees in natural minor',
        segmentId: 'pitch',
        prerequisites: ['scale_degree_major_full', 'ton_major_minor_key'],
      },
      {
        // Modes are taught by brightness, one changed note at a time: start from major and
        // step one notch brighter (Lydian, raised 4) or darker (Mixolydian, lowered 7), then
        // do the same around minor (Dorian, raised 6; Phrygian, lowered 2), and only then mix
        // all seven. Items are listed bright to dark so the answer buttons read as a scale.
        id: 'level_9',
        tier: 'pro',
        name: 'Modes: Brighter or Darker Than Major',
        type: 'mode',
        items: ['lydian', 'ionian', 'mixolydian'],
        unlockRequirement: 75,
        description: 'Major, then one note brighter (Lydian) or one note darker (Mixolydian)',
        segmentId: 'pitch',
        prerequisites: ['scale_degree_minor', 'level_6', 'int_all_harmonic'],
        establishTonality: false,
        maxQuestions: 12,
        intro: [
          {
            idea: 'A mode is a scale with one note moved.',
            purpose: "Start from major. Raise the 4th and it gets brighter, almost floating: that's Lydian. Lower the 7th and it gets earthier, like rock and folk: that's Mixolydian.",
            expectation: "You'll hear a low home note, then a scale up and back down. Is it brighter than major, major, or darker?",
          },
        ],
      },
      {
        id: 'modes_minor_family',
        tier: 'pro',
        name: 'Modes: Brighter or Darker Than Minor',
        type: 'mode',
        items: ['dorian', 'aeolian', 'phrygian'],
        unlockRequirement: 75,
        description: 'Minor, then one note brighter (Dorian) or one note darker (Phrygian)',
        segmentId: 'pitch',
        prerequisites: ['level_9'],
        establishTonality: false,
        maxQuestions: 12,
        intro: [
          {
            idea: 'Minor has neighbours too.',
            purpose: "Raise the 6th of natural minor and it lifts a little: that's Dorian, the sound of a lot of funk and jazz. Lower the 2nd and it darkens: that's Phrygian, with its Spanish edge.",
            expectation: "You'll hear the scale over a low home note. Is it brighter than minor, minor, or darker?",
          },
        ],
      },
      {
        id: 'level_10',
        tier: 'pro',
        name: 'All Seven Modes, Bright to Dark',
        type: 'mode',
        items: ['lydian', 'ionian', 'mixolydian', 'dorian', 'aeolian', 'phrygian', 'locrian'],
        unlockRequirement: 70,
        description: 'Place every mode on the scale from brightest to darkest',
        segmentId: 'pitch',
        prerequisites: ['modes_minor_family'],
        establishTonality: false,
        maxQuestions: 14,
        intro: [
          {
            idea: 'All seven modes sit on one line, from bright to dark.',
            purpose: 'Lydian, Ionian, Mixolydian, Dorian, Aeolian, Phrygian, Locrian: each one lowers one more note. Locrian, the darkest, even loses its 5th, so it never feels settled.',
            expectation: 'Hear the scale and place it on the line.',
          },
        ],
      },
    ],
  },

  // 5. INTERVALS — full coverage harmonic + melodic asc/desc
  {
    id: 'intervals',
    name: 'Intervals',
    description: 'Master all intervals in harmonic and melodic contexts',
    icon: '📏',
    color: 'green',
    levels: [
      {
        id: 'int_harmonic_5ths_octaves',
        name: 'Harmonic: Fifths and Octaves',
        type: 'interval',
        items: ['perfect_5th', 'octave'],
        intervalPresentation: 'harmonic',
        unlockRequirement: 75,
        description: 'Tell a perfect 5th from an octave, both notes played together',
        segmentId: 'intervals',
        prerequisites: ['found_consonance'],
        intro: [
          {
            idea: 'An interval is the distance between two pitches.',
            purpose: "Intervals are the alphabet of all melody and harmony. Once you can name them by ear, chord qualities and melodic shapes start reading like plain text.",
            expectation: "We'll start with two of the most stable intervals: the octave and the perfect 5th.",
          },
          {
            idea: 'Harmonic means both notes sound at once.',
            purpose: 'An octave blends so completely it can sound like one note. A 5th is open and hollow: you can hear two notes, but they fit.',
            expectation: "Listen, then tap which interval you heard. Miss one and you'll hear both side by side.",
          },
        ],
      },
      {
        id: 'int_harmonic_4ths_5ths',
        name: 'Harmonic: Fourths, Fifths and Octaves',
        type: 'interval',
        items: ['perfect_4th', 'perfect_5th', 'octave'],
        intervalPresentation: 'harmonic',
        // Learners named 4ths and 5ths 80-83% right one note after the other, 49-53% together
        // (Dec 2026). So it starts with the notes one at a time, then together
        // (src/lib/stabilityRamp.ts), and passes only from the together step.
        brokenFirst: true,
        unlockRequirement: 75,
        description: 'Recognize perfect 4ths, 5ths and octaves played together',
        segmentId: 'intervals',
        prerequisites: ['int_harmonic_5ths_octaves'],
        intro: [
          {
            idea: 'Now the 4th joins the 5th and the octave.',
            purpose: "The 4th is the 5th turned upside down: the same two note names, with the bottom one moved up an octave. That's why the two sound so alike.",
            expectation: 'Listen for how settled it sounds.',
          },
          {
            idea: 'The 5th rests. The 4th leans.',
            purpose: "Both are open and hollow, but the 5th sounds finished, while in a 4th the top note seems to want to step down. That lean is the thing to listen for.",
            expectation: "First you'll hear the low note, the high note, then both. Three right in a row and they come together only. Miss one and you'll hear both side by side.",
          },
        ],
      },
      {
        id: 'int_melodic_4ths_5ths_asc',
        name: 'Melodic: Fourths, Fifths and Octaves (Ascending)',
        type: 'interval',
        items: ['perfect_4th', 'perfect_5th', 'octave'],
        intervalPresentation: 'melodic',
        intervalDirection: 'ascending',
        unlockRequirement: 75,
        description: 'Identify ascending perfect 4ths, 5ths and octaves',
        segmentId: 'intervals',
        prerequisites: ['int_harmonic_4ths_5ths', 'found_higher_lower'],
      },
      {
        id: 'int_melodic_4ths_5ths_desc',
        name: 'Melodic: Fourths, Fifths and Octaves (Descending)',
        type: 'interval',
        items: ['perfect_4th', 'perfect_5th', 'octave'],
        intervalPresentation: 'melodic',
        intervalDirection: 'descending',
        unlockRequirement: 75,
        description: 'Identify descending perfect 4ths, 5ths and octaves',
        segmentId: 'intervals',
        prerequisites: ['int_melodic_4ths_5ths_asc'],
      },
      {
        id: 'int_harmonic_3rds',
        name: 'Harmonic: Thirds',
        type: 'interval',
        items: ['minor_3rd', 'major_3rd'],
        intervalPresentation: 'harmonic',
        unlockRequirement: 75,
        description: 'Distinguish major and minor 3rds played together',
        segmentId: 'intervals',
        prerequisites: ['int_harmonic_4ths_5ths'],
      },
      {
        id: 'int_melodic_3rds_asc',
        name: 'Melodic: Thirds (Ascending)',
        type: 'interval',
        items: ['minor_3rd', 'major_3rd'],
        intervalPresentation: 'melodic',
        intervalDirection: 'ascending',
        unlockRequirement: 75,
        description: 'Identify ascending major and minor 3rds',
        segmentId: 'intervals',
        prerequisites: ['int_harmonic_3rds', 'int_melodic_4ths_5ths_asc'],
      },
      {
        id: 'int_melodic_3rds_desc',
        name: 'Melodic: Thirds (Descending)',
        type: 'interval',
        items: ['minor_3rd', 'major_3rd'],
        intervalPresentation: 'melodic',
        intervalDirection: 'descending',
        unlockRequirement: 75,
        description: 'Identify descending major and minor 3rds',
        segmentId: 'intervals',
        prerequisites: ['int_melodic_3rds_asc'],
      },
      {
        id: 'int_harmonic_6ths',
        name: 'Harmonic: Sixths',
        type: 'interval',
        items: ['minor_6th', 'major_6th'],
        intervalPresentation: 'harmonic',
        unlockRequirement: 75,
        description: 'Recognize major and minor 6ths played together',
        segmentId: 'intervals',
        prerequisites: ['int_harmonic_3rds'],
      },
      {
        id: 'int_melodic_6ths_asc',
        name: 'Melodic: Sixths (Ascending)',
        type: 'interval',
        items: ['minor_6th', 'major_6th'],
        intervalPresentation: 'melodic',
        intervalDirection: 'ascending',
        unlockRequirement: 75,
        description: 'Identify ascending major and minor 6ths',
        segmentId: 'intervals',
        prerequisites: ['int_harmonic_6ths', 'int_melodic_3rds_asc'],
      },
      {
        id: 'int_melodic_6ths_desc',
        name: 'Melodic: Sixths (Descending)',
        type: 'interval',
        items: ['minor_6th', 'major_6th'],
        intervalPresentation: 'melodic',
        intervalDirection: 'descending',
        unlockRequirement: 75,
        description: 'Identify descending major and minor 6ths',
        segmentId: 'intervals',
        prerequisites: ['int_melodic_6ths_asc'],
      },
      {
        id: 'int_harmonic_2nds',
        name: 'Harmonic: Seconds',
        type: 'interval',
        items: ['minor_2nd', 'major_2nd'],
        intervalPresentation: 'harmonic',
        unlockRequirement: 75,
        description: 'Distinguish major and minor 2nds played together',
        segmentId: 'intervals',
        prerequisites: ['int_harmonic_3rds'],
      },
      {
        id: 'int_melodic_2nds_asc',
        name: 'Melodic: Seconds (Ascending)',
        type: 'interval',
        items: ['minor_2nd', 'major_2nd'],
        intervalPresentation: 'melodic',
        intervalDirection: 'ascending',
        unlockRequirement: 75,
        description: 'Identify ascending half steps and whole steps',
        segmentId: 'intervals',
        prerequisites: ['int_harmonic_2nds', 'int_melodic_3rds_asc'],
      },
      {
        id: 'int_melodic_2nds_desc',
        name: 'Melodic: Seconds (Descending)',
        type: 'interval',
        items: ['minor_2nd', 'major_2nd'],
        intervalPresentation: 'melodic',
        intervalDirection: 'descending',
        unlockRequirement: 75,
        description: 'Identify descending half steps and whole steps',
        segmentId: 'intervals',
        prerequisites: ['int_melodic_2nds_asc'],
      },
      {
        id: 'int_harmonic_7ths',
        name: 'Harmonic: Sevenths',
        type: 'interval',
        items: ['minor_7th', 'major_7th'],
        intervalPresentation: 'harmonic',
        unlockRequirement: 75,
        description: 'Recognize major and minor 7ths played together',
        segmentId: 'intervals',
        prerequisites: ['int_harmonic_2nds'],
      },
      {
        id: 'int_melodic_7ths_asc',
        name: 'Melodic: Sevenths (Ascending)',
        type: 'interval',
        items: ['minor_7th', 'major_7th'],
        intervalPresentation: 'melodic',
        intervalDirection: 'ascending',
        unlockRequirement: 75,
        description: 'Identify ascending major and minor 7ths',
        segmentId: 'intervals',
        prerequisites: ['int_harmonic_7ths', 'int_melodic_2nds_asc'],
      },
      {
        id: 'int_melodic_7ths_desc',
        name: 'Melodic: Sevenths (Descending)',
        type: 'interval',
        items: ['minor_7th', 'major_7th'],
        intervalPresentation: 'melodic',
        intervalDirection: 'descending',
        unlockRequirement: 75,
        description: 'Identify descending major and minor 7ths',
        segmentId: 'intervals',
        prerequisites: ['int_melodic_7ths_asc'],
      },
      {
        id: 'int_harmonic_tritone_maj7',
        name: 'Harmonic: Tritones and Major Sevenths',
        type: 'interval',
        items: ['tritone', 'major_7th'],
        intervalPresentation: 'harmonic',
        unlockRequirement: 70,
        description: 'Distinguish tritones from major 7ths harmonically',
        segmentId: 'intervals',
        prerequisites: ['int_harmonic_7ths'],
      },
      {
        id: 'int_melodic_tritone_maj7_asc',
        name: 'Melodic: Tritones and Major Sevenths (Ascending)',
        type: 'interval',
        items: ['tritone', 'major_7th'],
        intervalPresentation: 'melodic',
        intervalDirection: 'ascending',
        unlockRequirement: 70,
        description: 'Identify ascending tritones vs major 7ths',
        segmentId: 'intervals',
        prerequisites: ['int_harmonic_tritone_maj7', 'int_melodic_7ths_asc'],
      },
      {
        id: 'int_melodic_tritone_maj7_desc',
        name: 'Melodic: Tritones and Major Sevenths (Descending)',
        type: 'interval',
        items: ['tritone', 'major_7th'],
        intervalPresentation: 'melodic',
        intervalDirection: 'descending',
        unlockRequirement: 70,
        description: 'Identify descending tritones vs major 7ths',
        segmentId: 'intervals',
        prerequisites: ['int_melodic_tritone_maj7_asc'],
      },
      {
        id: 'int_all_harmonic',
        name: 'All Intervals: Harmonic',
        type: 'interval',
        items: ['minor_2nd', 'major_2nd', 'minor_3rd', 'major_3rd', 'perfect_4th', 'tritone', 'perfect_5th', 'minor_6th', 'major_6th', 'minor_7th', 'major_7th', 'octave'],
        intervalPresentation: 'harmonic',
        unlockRequirement: 70,
        description: 'Master all intervals played harmonically',
        segmentId: 'intervals',
        prerequisites: ['int_harmonic_tritone_maj7', 'int_harmonic_6ths'],
      },
      {
        id: 'int_all_melodic_asc',
        name: 'All Intervals: Melodic (Ascending)',
        type: 'interval',
        items: ['minor_2nd', 'major_2nd', 'minor_3rd', 'major_3rd', 'perfect_4th', 'tritone', 'perfect_5th', 'minor_6th', 'major_6th', 'minor_7th', 'major_7th', 'octave'],
        intervalPresentation: 'melodic',
        intervalDirection: 'ascending',
        unlockRequirement: 70,
        description: 'Master all ascending intervals',
        segmentId: 'intervals',
        prerequisites: ['int_all_harmonic', 'int_melodic_tritone_maj7_asc', 'int_melodic_6ths_asc'],
      },
      {
        id: 'int_all_melodic_desc',
        name: 'All Intervals: Melodic (Descending)',
        type: 'interval',
        items: ['minor_2nd', 'major_2nd', 'minor_3rd', 'major_3rd', 'perfect_4th', 'tritone', 'perfect_5th', 'minor_6th', 'major_6th', 'minor_7th', 'major_7th', 'octave'],
        intervalPresentation: 'melodic',
        intervalDirection: 'descending',
        unlockRequirement: 70,
        description: 'Master all descending intervals',
        segmentId: 'intervals',
        prerequisites: ['int_all_melodic_asc', 'int_melodic_tritone_maj7_desc', 'int_melodic_6ths_desc'],
      },
    ],
  },

  // 6. CHORDS — quality, inversions, in-key function (was scattered across pitch / triads / sevenths stubs)
  {
    id: 'chords',
    name: 'Chords',
    description: 'Quality, inversions, and chord function inside a key',
    icon: '🎹',
    color: 'yellow',
    levels: [
      {
        id: 'level_1',
        name: 'Tonic Major vs Minor Thirds',
        type: 'interval',
        items: ['minor_3rd', 'major_3rd'],
        scaleDegrees: [0],
        unlockRequirement: 80,
        description: 'Learn major and minor thirds from the root note',
        // No key first: after a major scale, the minor 3rd's top note is the one outside it,
        // so "sounds out of place" gave the answer away. A fresh starting note every question.
        primerKind: 'none',
        questionsPerKey: 1,
        segmentId: 'chords',
        prerequisites: ['scale_degree_major_1'],
      },
      {
        id: 'level_2',
        name: 'Dominant Major vs Minor Thirds',
        type: 'interval',
        items: ['minor_3rd', 'major_3rd'],
        scaleDegrees: [4],
        unlockRequirement: 80,
        description: 'Practice major and minor thirds from new starting notes',
        // No key first, as in Tonic Major vs Minor Thirds: the minor 3rd on the 5th leaves the key.
        primerKind: 'none',
        questionsPerKey: 1,
        segmentId: 'chords',
        prerequisites: ['level_1'],
      },
      {
        id: 'level_3',
        name: 'All Thirds in Scale',
        type: 'interval',
        items: ['minor_3rd', 'major_3rd'],
        unlockRequirement: 75,
        description: 'Identify thirds from any scale degree',
        segmentId: 'chords',
        prerequisites: ['level_2', 'scale_degree_major_full'],
      },
      {
        id: 'level_4',
        name: 'Tonic Triads (I and vi)',
        type: 'triad',
        items: ['major', 'minor'],
        scaleDegrees: [0, 5],
        unlockRequirement: 80,
        description: 'Learn the tonic major chord and its relative minor',
        segmentId: 'chords',
        prerequisites: ['level_1', 'int_harmonic_3rds', 'int_harmonic_4ths_5ths'],
        intro: [
          {
            idea: 'A triad stacks three notes: root, third, fifth.',
            purpose: "Chord quality (major vs minor) is decided by one interval — the third. Training your ear to snap-judge that interval is the whole game of harmonic listening.",
            expectation: "You'll hear a chord played all at once.",
          },
          {
            idea: "We'll start with just two: the I chord (major) and the vi (minor).",
            purpose: "They share two notes but feel worlds apart. If you can tell these two, you can hear major-vs-minor anywhere.",
            expectation: "Listen, then tap major or minor.",
          },
        ],
      },
      {
        // Was "Dominant Triads (V)", a triad lesson whose only answer was "major". Now the
        // first chord-function lesson: which of the three primary chords is it? Same id, so
        // saved progress carries over; reviews drop the old 'major' item (isStillAskable).
        id: 'level_5',
        tier: 'pro',
        name: 'Primary Chords: I, IV or V?',
        type: 'scale_degree',
        items: ['1', '4', '5'],
        context: 'major_triads',
        unlockRequirement: 80,
        description: 'Hear a chord in the key and name it: home (I), four (IV) or five (V)',
        segmentId: 'chords',
        prerequisites: ['level_4', 'ton_cadence_basic'],
        primerKind: 'cadence',
        intro: [
          {
            idea: 'Three chords carry most songs: I, IV and V.',
            purpose: "I is home. IV leans away and feels open. V pulls hard back to I. Hearing which one is playing is how you work out a song's chords by ear.",
            expectation: "You'll hear the key, then one chord. Is it I, IV or V?",
          },
        ],
      },
      {
        id: 'level_6',
        tier: 'pro',
        name: 'All Diatonic Triads',
        type: 'triad',
        items: ['major', 'minor', 'diminished', 'augmented'],
        unlockRequirement: 75,
        description: 'Identify all triad qualities — major, minor, diminished, augmented',
        segmentId: 'chords',
        prerequisites: ['level_5', 'level_3'],
      },
      {
        id: 'inv_triad_basic',
        tier: 'pro',
        name: 'Triad Inversions: Major',
        type: 'inversion',
        items: ['root', 'first', 'second'],
        inversionKind: 'triad',
        inversionQualities: ['major'],
        unlockRequirement: 75,
        description: 'Identify root, 1st, and 2nd inversion of a major triad',
        segmentId: 'chords',
        prerequisites: ['level_4'],
        intro: [
          {
            idea: 'An inversion is the same chord with a different note in the bass.',
            purpose: "A C-major chord with E in the bass sounds different from one with C in the bass — same notes, different gravity. Hearing inversions unlocks how composers smooth voice leading.",
            expectation: "You'll hear one chord. Tap which inversion it is.",
          },
        ],
      },
      {
        id: 'inv_triad_full',
        tier: 'pro',
        name: 'Triad Inversions: All Qualities',
        type: 'inversion',
        items: ['root', 'first', 'second'],
        inversionKind: 'triad',
        inversionQualities: ['major', 'minor', 'diminished'],
        unlockRequirement: 70,
        description: 'Identify inversions across major, minor, and diminished triads',
        segmentId: 'chords',
        prerequisites: ['inv_triad_basic', 'level_6'],
      },
      {
        id: 'scale_degree_major_triads',
        tier: 'pro',
        name: 'Major Scale Triads (Harmonic)',
        type: 'scale_degree',
        items: ['1', '2', '3', '4', '5', '6', '7'],
        context: 'major_triads',
        unlockRequirement: 70,
        description: 'Identify triads built on each scale degree in major',
        segmentId: 'chords',
        prerequisites: ['level_6', 'scale_degree_major_full'],
        // Advanced: cadence alone is enough scaffolding. Skip the scale to keep the
        // chord-quality decision in focus rather than re-cuing the diatonic shape.
        primerKind: 'cadence',
      },
      {
        id: 'scale_degree_minor_triads',
        tier: 'pro',
        name: 'Minor Scale Triads (Harmonic)',
        type: 'scale_degree',
        items: ['1', '2', '3', '4', '5', '6', '7'],
        context: 'minor_triads',
        unlockRequirement: 70,
        description: 'Identify triads built on each scale degree in minor',
        segmentId: 'chords',
        prerequisites: ['scale_degree_major_triads', 'scale_degree_minor'],
        primerKind: 'cadence',
      },
      {
        id: 'level_7',
        tier: 'pro',
        name: 'Common Seventh Chords',
        type: 'seventh_chord',
        items: ['major_7', 'minor_7', 'dominant_7'],
        unlockRequirement: 75,
        description: 'Learn the most common seventh chords',
        segmentId: 'chords',
        prerequisites: ['level_6'],
        intro: [
          {
            idea: 'A 7th chord is a triad with one extra voice on top.',
            purpose: "That added 7th is the entire sound of jazz, soul, and sophisticated pop. Three 7th qualities cover the vast majority of real-world progressions.",
            expectation: "You'll hear a four-note chord.",
          },
          {
            idea: 'Three flavors: major-7 (dreamy), minor-7 (cool), dominant-7 (tense, wants to resolve).',
            purpose: "Each has a clearly different emotional pull. Once your ear tags them, chord charts start speaking plain English.",
            expectation: "Listen and tap the one you heard.",
          },
        ],
      },
      {
        id: 'level_8',
        tier: 'pro',
        name: 'Advanced Seventh Chords',
        type: 'seventh_chord',
        items: ['major_7', 'minor_7', 'dominant_7', 'half_diminished_7', 'diminished_7', 'minor_major_7'],
        unlockRequirement: 70,
        description: 'Master all seventh chord qualities',
        segmentId: 'chords',
        prerequisites: ['level_7'],
      },
      {
        id: 'inv_seventh',
        tier: 'pro',
        name: 'Seventh-Chord Inversions',
        type: 'inversion',
        items: ['root', 'first', 'second', 'third'],
        inversionKind: 'seventh',
        inversionQualities: ['dominant_7', 'major_7', 'minor_7'],
        unlockRequirement: 70,
        description: 'Identify root, 1st, 2nd, and 3rd inversion of a 7th chord',
        segmentId: 'chords',
        prerequisites: ['level_8', 'inv_triad_full'],
      },
      {
        id: 'scale_degree_major_7ths',
        tier: 'pro',
        name: 'Major Scale 7th Chords',
        type: 'scale_degree',
        items: ['1', '2', '3', '4', '5', '6', '7'],
        context: 'major_7ths',
        unlockRequirement: 70,
        description: 'Identify 7th chords built on each scale degree in major',
        segmentId: 'chords',
        prerequisites: ['scale_degree_major_triads', 'level_8'],
      },
      {
        id: 'scale_degree_minor_7ths',
        tier: 'pro',
        name: 'Minor Scale 7th Chords',
        type: 'scale_degree',
        items: ['1', '2', '3', '4', '5', '6', '7'],
        context: 'minor_7ths',
        unlockRequirement: 70,
        description: 'Identify 7th chords built on each scale degree in minor',
        segmentId: 'chords',
        prerequisites: ['scale_degree_major_7ths', 'scale_degree_minor_triads'],
      },
    ],
  },

  // 7. PROGRESSIONS — cadences, common pop, jazz, secondary dominants, modulation
  {
    id: 'progressions',
    name: 'Cadences & Progressions',
    description: 'Hear chord movement — cadences, pop progressions, jazz turnarounds',
    icon: '🎼',
    color: 'blue',
    levels: [
      {
        id: 'cad_full',
        tier: 'pro',
        name: 'Full Cadences',
        type: 'cadence',
        items: ['authentic', 'plagal', 'half', 'deceptive'],
        cadenceMode: 'major',
        unlockRequirement: 70,
        description: 'Identify authentic, plagal, half, and deceptive cadences',
        segmentId: 'progressions',
        prerequisites: ['ton_cadence_basic', 'scale_degree_major_triads'],
        maxQuestions: 12,
        intro: [
          {
            idea: 'Four ways a phrase can end.',
            purpose: "Authentic resolves. Plagal blesses. Half pauses. Deceptive surprises. Identifying each by ear is the difference between hearing 'chords' and hearing 'phrases.'",
            expectation: "Listen to four chords. Tap the cadence.",
          },
        ],
      },
      {
        id: 'prog_pop_diatonic',
        tier: 'pro',
        name: 'Pop Progressions',
        type: 'progression',
        items: ['I_V_vi_IV', 'vi_IV_I_V', 'I_vi_IV_V', 'I_IV_V_I'],
        unlockRequirement: 70,
        description: 'Recognize the four chord progressions behind most pop songs',
        segmentId: 'progressions',
        prerequisites: ['cad_full'],
        maxQuestions: 12,
        intro: [
          {
            idea: 'Most pop songs share a tiny vocabulary of chord progressions.',
            purpose: "I-V-vi-IV alone covers a thousand hits. Hearing the progression by name turns 'this song sounds like that song' into 'these two songs use the same four chords.'",
            expectation: "Listen to four chords. Tap the progression.",
          },
        ],
      },
      {
        id: 'prog_jazz_cadence',
        tier: 'pro',
        name: 'ii-V-I (Major and Minor)',
        type: 'progression',
        items: ['ii_V_I_major', 'ii_V_i_minor'],
        unlockRequirement: 75,
        description: 'The jazz workhorse — ii-V-I in major vs minor',
        segmentId: 'progressions',
        prerequisites: ['prog_pop_diatonic', 'level_8'],
      },
      {
        id: 'prog_secondary_dominants',
        tier: 'pro',
        name: 'Secondary Dominants',
        type: 'progression',
        items: ['V_of_V', 'V_of_vi', 'V_of_ii', 'V_of_IV'],
        unlockRequirement: 70,
        description: 'Hear which diatonic chord just got tonicized',
        segmentId: 'progressions',
        prerequisites: ['prog_jazz_cadence'],
        maxQuestions: 12,
        intro: [
          {
            idea: 'A secondary dominant treats a non-tonic chord as if it were a tonic, briefly.',
            purpose: "V-of-V is the classic move that pulls toward the dominant before resolving. Hearing which chord is being tonicized is what lets you transcribe modulating sections.",
            expectation: "Listen to four chords. Tap which secondary dominant target you heard.",
          },
        ],
      },
      {
        id: 'prog_modulation_pivot',
        tier: 'pro',
        name: 'Did the Key Change?',
        type: 'progression',
        items: ['stay_in_key', 'modulation_to_V', 'modulation_to_vi'],
        unlockRequirement: 70,
        description: 'Detect modulation from a four-chord phrase',
        segmentId: 'progressions',
        prerequisites: ['prog_secondary_dominants'],
      },
    ],
  },

  // 8. JAZZ HARMONY — extensions, altered dominants, modal interchange, voicings
  {
    id: 'jazz_harmony',
    name: 'Jazz Harmony',
    description: 'Extensions, altered dominants, borrowed chords, voicings',
    icon: '🎷',
    color: 'violet',
    levels: [
      {
        id: 'jazz_dom_extensions',
        tier: 'pro',
        name: 'Dominant Extensions (9, 11, 13)',
        type: 'chord_extension',
        items: ['9', '11', '13'],
        extensionTarget: 'V',
        unlockRequirement: 70,
        description: 'Hear which extension colors the V chord',
        segmentId: 'jazz_harmony',
        prerequisites: ['prog_jazz_cadence'],
        maxQuestions: 10,
        intro: [
          {
            idea: 'A dominant 7th can stack a 9, 11, or 13 on top — each adds a different color.',
            purpose: "These extensions are the working palette of jazz. Telling V9 from V13 is what makes a chart audible by ear instead of by squinting at the page.",
            expectation: "Cadence to V (with extension) and back to I. Tap which extension you heard.",
          },
        ],
      },
      {
        id: 'jazz_altered_dominants',
        tier: 'pro',
        name: 'Altered Dominants',
        type: 'chord_extension',
        items: ['7b9', '7s9', '7s11', '7b13'],
        extensionTarget: 'V',
        unlockRequirement: 65,
        description: 'Identify ♭9, ♯9, ♯11, and ♭13 over V7',
        segmentId: 'jazz_harmony',
        prerequisites: ['jazz_dom_extensions'],
        maxQuestions: 12,
      },
      {
        id: 'jazz_modal_interchange',
        tier: 'pro',
        name: 'Modal Interchange',
        type: 'borrowed_chord',
        items: ['iv', 'bIII', 'bVI', 'bVII'],
        unlockRequirement: 70,
        description: 'Hear chords borrowed from the parallel minor',
        segmentId: 'jazz_harmony',
        prerequisites: ['jazz_dom_extensions'],
        maxQuestions: 12,
        intro: [
          {
            idea: 'Modal interchange borrows a chord from the parallel minor into a major key.',
            purpose: "iv, ♭III, ♭VI, ♭VII — they color a major progression with shadow without changing the key. Hearing them in real time turns moody pop bridges into recognizable moves.",
            expectation: "Listen to a four-chord phrase. Tap which borrowed chord appeared.",
          },
        ],
      },
      {
        id: 'jazz_voicings',
        tier: 'pro',
        name: 'Voicings (Closed, Drop-2, Quartal, Upper Structure)',
        type: 'voicing',
        items: ['closed', 'drop2', 'quartal', 'upper_structure'],
        voicingChord: 'maj7',
        unlockRequirement: 65,
        description: 'Same chord, different vertical layouts — tell them apart',
        segmentId: 'jazz_harmony',
        prerequisites: ['jazz_altered_dominants'],
        maxQuestions: 10,
        intro: [
          {
            idea: 'A voicing is how a chord is laid out vertically.',
            purpose: "Closed is dense, drop-2 spreads it, quartal opens it up in 4ths, upper-structure stacks a triad over a bass note. Same chord, very different sound — and pianists / arrangers cycle these constantly.",
            expectation: "Listen to one chord. Tap which voicing it is.",
          },
        ],
      },
    ],
  },

  // 9. RHYTHM — same/diff, tap-back, subdivisions, meter, dictation.
  {
    id: 'rhythm',
    name: 'Rhythm',
    description: 'Same or different, tap-back, subdivisions, meter, dictation',
    icon: '🥁',
    color: 'orange',
    levels: [
      {
        id: 'rhy_same_diff',
        name: 'Same or Different Rhythm',
        type: 'rhythm',
        rhythmKind: 'same_diff',
        rhythmBpm: 100,
        items: ['same', 'different'],
        unlockRequirement: 80,
        description: 'Two short patterns, a bar apart, over a steady click. Are they identical?',
        // Only differences that are easy to hear; moved hits are the next lesson's job.
        rhythmChanges: ['other_pattern', 'added', 'dropped'],
        segmentId: 'rhythm',
        prerequisites: ['found_higher_lower'],
        maxQuestions: 10,
        intro: [
          {
            idea: 'Two short rhythmic patterns over a steady click: four clicks to count you in, the first pattern, a bar of just the click, then the second.',
            purpose: "Hearing whether two rhythms match is the rhythmic equivalent of same-or-different pitch matching — the ground floor of every rhythm skill that follows.",
            expectation: "Feel the click, then compare. If the pattern changes, or a hit is added or missing, they're different. Replay as often as you like.",
          },
        ],
      },
      {
        id: 'rhy_tap_back',
        name: 'Tap Back the Rhythm',
        type: 'rhythm',
        rhythmKind: 'tap_back',
        rhythmBpm: 100,
        rhythmTapToleranceMs: 140,
        rhythmPassScore: 0.7,
        items: ['matched'],
        responseModes: ['tap'],
        unlockRequirement: 70,
        description: 'Listen to a pattern, then tap it back along with the replay',
        segmentId: 'rhythm',
        prerequisites: ['rhy_same_diff'],
        maxQuestions: 8,
        intro: [
          {
            idea: 'Hear a short rhythm, then tap along with it.',
            purpose: "Producing rhythm with your body — even just a finger tap — wires it in differently than passive listening. This is the move that makes rhythmic patterns muscle memory, not abstractions.",
            expectation: "The pattern plays once. When you click start, it plays again — tap the pad once for each onset.",
          },
        ],
      },
      {
        id: 'rhy_same_diff_moved',
        name: 'Same or Different Rhythm: Moved Hits',
        type: 'rhythm',
        rhythmKind: 'same_diff',
        rhythmBpm: 100,
        // One hit moved by an eighth, or (harder) a sixteenth: the differences that need a
        // steady sense of the beat, kept out of the first rhythm lesson.
        rhythmChanges: ['moved', 'nudged'],
        items: ['same', 'different'],
        unlockRequirement: 80,
        description: 'Two patterns over a steady click, where one hit may land a little early or late.',
        segmentId: 'rhythm',
        prerequisites: ['rhy_same_diff'],
        maxQuestions: 10,
        intro: [
          {
            idea: 'The same two-pattern question, with a harder difference: nothing added or missing, but one hit may land an eighth or a sixteenth early or late.',
            purpose: "Hearing a hit that's slightly off the beat is what makes swing, syncopation and tight playing in a band possible. It needs the beat inside you, not just the pattern.",
            expectation: "Keep the click in your head and listen for one hit that lands somewhere else. Replay as often as you like.",
          },
        ],
      },
      {
        id: 'rhy_subdivisions',
        tier: 'pro',
        name: 'Subdivisions',
        type: 'rhythm',
        rhythmKind: 'subdivision',
        rhythmBpm: 100,
        items: ['eighths', 'sixteenths', 'triplets', 'dotted'],
        unlockRequirement: 70,
        description: '8ths, 16ths, triplets, or dotted-eighth + sixteenth?',
        segmentId: 'rhythm',
        prerequisites: ['rhy_same_diff'],
        maxQuestions: 12,
        intro: [
          {
            idea: 'A bar can be divided in different ways — 2 per beat, 4 per beat, 3 per beat, or uneven.',
            purpose: "Telling 8ths from 16ths from triplets from dotted is the basic rhythmic vocabulary of every chart you'll ever read. Hearing the difference is what lets you catch a producer's groove from a single bar.",
            expectation: "One bar plays. Pick which subdivision you heard.",
          },
        ],
      },
      {
        id: 'rhy_meter',
        tier: 'pro',
        name: 'Meter',
        type: 'rhythm',
        rhythmKind: 'meter',
        rhythmBpm: 100,
        items: ['2/4', '3/4', '4/4', '6/8', '5/4'],
        unlockRequirement: 70,
        description: 'Hear the bar grouping — 2/4 vs 3/4 vs 4/4 vs 6/8 vs 5/4',
        segmentId: 'rhythm',
        prerequisites: ['rhy_subdivisions'],
        maxQuestions: 12,
        intro: [
          {
            idea: 'A meter is how many beats group into one bar.',
            purpose: "The same notes feel completely different in 3/4 (waltz), 4/4 (rock), or 6/8 (lilting). Counting bar lengths by ear unlocks song-form analysis and helps you transcribe time signatures from recordings.",
            expectation: "A metronome with accents plays for two bars. Pick the meter.",
          },
        ],
      },
      {
        id: 'rhy_dictation',
        tier: 'pro',
        name: 'Rhythmic Dictation',
        type: 'rhythm',
        rhythmKind: 'dictation',
        rhythmBpm: 100,
        rhythmPassScore: 1.0,
        items: ['matched'],
        responseModes: ['grid'],
        unlockRequirement: 70,
        description: 'Hear a 1-bar pattern, then mark the cells where each hit landed',
        segmentId: 'rhythm',
        prerequisites: ['rhy_tap_back', 'rhy_meter'],
        maxQuestions: 8,
        intro: [
          {
            idea: 'Listen to a one-bar rhythm, then write it down on a beat grid.',
            purpose: "Dictation is the most demanding rhythm skill — it requires hearing AND placing each onset on a 16th-note grid. Get this and you can transcribe drum parts by ear.",
            expectation: "Tap the cells where each hit landed. Use the replay button as many times as you need.",
          },
        ],
      },
    ],
  },

  // 10. MELODIC DICTATION — hear a short melody in a key, write it down as scale degrees.
  // Grows the way the interval and scale-degree sections do: steps within 1 to 5, then
  // skips, then the whole scale across the tonic (so 7 can resolve up to 1), then minor.
  // Every melody starts and ends on a stable note (1, 3 or 5), like real tunes do.
  {
    id: 'melodic_dictation',
    name: 'Melodic Dictation',
    description: 'Listen, then reconstruct what you heard',
    icon: '✍️',
    color: 'teal',
    levels: [
      {
        id: 'md_steps_3',
        tier: 'pro',
        name: 'Three Notes, Step by Step',
        type: 'melodic_dictation',
        items: ['1', '2', '3', '4', '5'],
        melodyRules: { length: 3, range: [0, 4], maxLeap: 1, startDegrees: [1, 3, 5], endDegrees: [1, 3, 5] },
        melodyScale: 'major',
        unlockRequirement: 75,
        description: 'Write down a three-note melody that moves by step',
        segmentId: 'melodic_dictation',
        prerequisites: ['scale_degree_major_2'],
        establishTonality: false,
        maxQuestions: 10,
        intro: [
          {
            idea: 'Dictation is scale degrees, one after another.',
            purpose: "You already hear where a single note sits in the key. A melody is just several of those in a row, and writing them down is how you learn songs by ear.",
            expectation: "You'll hear the home chord, then three notes that move by step. Tap their numbers in order, then check.",
          },
        ],
      },
      {
        id: 'md_skips_4',
        tier: 'pro',
        name: 'Four Notes, Steps and Skips',
        type: 'melodic_dictation',
        items: ['1', '2', '3', '4', '5'],
        melodyRules: { length: 4, range: [0, 4], maxLeap: 2, startDegrees: [1, 3, 5], endDegrees: [1, 3, 5] },
        melodyScale: 'major',
        unlockRequirement: 70,
        description: 'Four notes within 1 to 5, now with skips of a third',
        segmentId: 'melodic_dictation',
        prerequisites: ['md_steps_3'],
        establishTonality: false,
        maxQuestions: 10,
      },
      {
        id: 'md_full_5',
        tier: 'pro',
        name: 'Five Notes, the Whole Scale',
        type: 'melodic_dictation',
        items: ['1', '2', '3', '4', '5', '6', '7'],
        melodyRules: { length: 5, range: [-2, 7], maxLeap: 4, startDegrees: [1, 3, 5], endDegrees: [1, 3, 5] },
        melodyScale: 'major',
        unlockRequirement: 70,
        description: 'Five notes across the whole scale, leaps up to a fifth',
        segmentId: 'melodic_dictation',
        prerequisites: ['md_skips_4', 'scale_degree_major_full'],
        establishTonality: false,
        maxQuestions: 10,
        intro: [
          {
            idea: 'Now the melody can cross home.',
            purpose: 'Tunes dip below the tonic and climb past it. 7 pulling up to 1 is the strongest pull in music, so listen for it.',
            expectation: 'Five notes, any degree. A note can be above or below home; write its number either way.',
          },
        ],
      },
      {
        id: 'md_minor_4',
        tier: 'pro',
        name: 'Minor-Key Melodies',
        type: 'melodic_dictation',
        items: ['1', '2', '3', '4', '5'],
        melodyRules: { length: 4, range: [0, 4], maxLeap: 2, startDegrees: [1, 3, 5], endDegrees: [1, 3, 5] },
        melodyScale: 'natural_minor',
        unlockRequirement: 70,
        description: 'Four notes in a minor key, steps and skips',
        segmentId: 'melodic_dictation',
        prerequisites: ['md_skips_4', 'scale_degree_minor'],
        establishTonality: false,
        maxQuestions: 10,
      },
    ],
  },

  // 11. SIGHT SINGING — empty stub. Batch 6 will populate (sing-from-degrees, sing-from-notation).
  {
    id: 'sight_singing',
    name: 'Sight Singing',
    description: 'Sing what you read — degrees first, notation later',
    icon: '🎙',
    color: 'pink',
    levels: [],
  },

  // 12. MODAL & MODERN — empty stub. Batch 8 will populate (color, polychords, post-tonal).
  {
    id: 'modal_modern',
    name: 'Modal & Modern',
    description: 'Modal color, polychords, bitonal, post-tonal textures',
    icon: '🌌',
    color: 'indigo',
    levels: [],
  },

  // The Read Music and Guitar paths: separate courses, each with its own sections.
  ...READ_SEGMENTS,
  ...GUITAR_SEGMENTS,
  ...RHYTHM_SEGMENTS,
  ...THEORY_SEGMENTS,
  ...HISTORY_SEGMENTS,
];

// Every lesson in every path. Look lessons up by id here; walk a path with lessonsInPath.
export const CURRICULUM: CurriculumLevel[] = CURRICULUM_SEGMENTS.flatMap(segment => segment.levels);

export interface PathInfo {
  id: PathId;
  name: string;
  short: string;
  description: string;
}

/** The courses a learner picks between. Ear training is the original one. */
export const PATHS: PathInfo[] = [
  { id: 'ear', name: 'Ear Training', short: 'Ear', description: 'Hear intervals, chords and progressions' },
  { id: 'read', name: 'Read Music', short: 'Read', description: 'From treble and bass clef to a full score' },
  { id: 'guitar', name: 'Guitar & Bass', short: 'Guitar', description: 'The neck as one pattern: notes, shapes, chords and scales, on guitar and bass' },
  { id: 'rhythm', name: 'Rhythm', short: 'Rhythm', description: 'Read rhythms and tap them; hear rhythms and find them on paper' },
  { id: 'theory', name: 'Music Theory', short: 'Theory', description: 'Scales, keys, chords and cadences: how music is built' },
  { id: 'history', name: 'Music History', short: 'History', description: 'The eras, the composers, and how each style sounds' },
];
export const DEFAULT_PATH: PathId = 'ear';
export const isPathId = (v: unknown): v is PathId => PATHS.some((p) => p.id === v);

export const pathOfSegment = (segment: CurriculumSegment): PathId => segment.pathId ?? 'ear';
const PATH_OF_LEVEL = new Map(CURRICULUM_SEGMENTS.flatMap((seg) => seg.levels.map((l) => [l.id, pathOfSegment(seg)] as const)));
/** Which path a lesson belongs to. Unknown ids count as ear training. */
export const pathOfLevel = (levelOrId: CurriculumLevel | string): PathId =>
  PATH_OF_LEVEL.get(typeof levelOrId === 'string' ? levelOrId : levelOrId.id) ?? 'ear';
export const segmentsInPath = (path: PathId) => CURRICULUM_SEGMENTS.filter((s) => pathOfSegment(s) === path);
export const lessonsInPath = (path: PathId) => CURRICULUM.filter((l) => pathOfLevel(l) === path);

/**
 * The order lessons are taught in, across sections. The path still shows lessons by
 * section; this decides what "continue" and "next lesson" offer. Each skill comes when
 * what it builds on is in place: major and minor chords right after 3rds and 5ths (a
 * triad is a third and a fifth), cadences once chords are known, the tritone and 7ths
 * late, and modes only after the full scale, the triads and every interval. Rhythm and
 * singing are spread through rather than left to the end.
 *
 * Every lesson must appear exactly once, after all of its prerequisites
 * (curriculum.test.ts checks both). Lesson ids are permanent: progress, mastery and
 * reviews are stored by id, so never rename or reuse one.
 */
export const TEACHING_ORDER: string[] = [
  'found_higher_lower', 'found_same_diff', 'found_beating', 'found_consonance',
  'voice_match_pitch', 'voice_resting_tone',
  'ton_stable_unstable', 'ton_stable_unstable_all', 'ton_is_tonic', 'ton_major_minor_key',
  'scale_degree_major_1', 'voice_step_up', 'voice_step_down',
  'int_harmonic_5ths_octaves', 'int_harmonic_4ths_5ths', 'int_melodic_4ths_5ths_asc', 'int_melodic_4ths_5ths_desc',
  'int_harmonic_3rds', 'int_melodic_3rds_asc', 'int_melodic_3rds_desc',
  'voice_skip_third', 'voice_skip_fifth',
  'level_1', 'level_4',
  'ton_cadence_basic', 'rhy_same_diff', 'rhy_same_diff_moved',
  'voice_pivot_tonic', 'voice_pivot_inverted', 'voice_arpeggio_triad', 'voice_thirds_moving',
  'scale_degree_major_2', 'md_steps_3', 'scale_degree_major_full',
  'int_harmonic_6ths', 'int_melodic_6ths_asc', 'int_melodic_6ths_desc',
  'int_harmonic_2nds', 'int_melodic_2nds_asc', 'int_melodic_2nds_desc',
  'level_2', 'level_5', 'inv_triad_basic',
  'scale_degree_minor', 'voice_pentachord_major', 'voice_pentachord_minor', 'voice_scale_major', 'voice_scale_minor',
  'md_skips_4',
  'level_3', 'level_6', 'scale_degree_major_triads', 'scale_degree_minor_triads', 'voice_triad_moving', 'inv_triad_full', 'md_minor_4',
  'rhy_tap_back', 'rhy_subdivisions', 'rhy_meter', 'rhy_dictation',
  'int_harmonic_7ths', 'int_melodic_7ths_asc', 'int_melodic_7ths_desc',
  'int_harmonic_tritone_maj7', 'int_melodic_tritone_maj7_asc', 'int_melodic_tritone_maj7_desc',
  'int_all_harmonic', 'int_all_melodic_asc', 'int_all_melodic_desc',
  'level_9', 'modes_minor_family', 'voice_pentachord_moving', 'level_10', 'md_full_5',
  'level_7', 'level_8', 'inv_seventh', 'scale_degree_major_7ths', 'scale_degree_minor_7ths',
  'cad_full', 'prog_pop_diatonic', 'prog_jazz_cadence', 'prog_secondary_dominants', 'prog_modulation_pivot',
  'jazz_dom_extensions', 'jazz_altered_dominants', 'jazz_modal_interchange', 'jazz_voicings',
];

/** Each path's teaching order. Same rules as TEACHING_ORDER (curriculum.test.ts checks every path). */
export const PATH_TEACHING_ORDER: Record<PathId, string[]> = {
  ear: TEACHING_ORDER,
  read: READ_TEACHING_ORDER,
  guitar: GUITAR_TEACHING_ORDER,
  rhythm: RHYTHM_TEACHING_ORDER,
  theory: THEORY_TEACHING_ORDER,
  history: HISTORY_TEACHING_ORDER,
};

/** A path's lessons in teaching order. Any lesson missing from its order goes at the end. */
function taughtIn(path: PathId): CurriculumLevel[] {
  const order = PATH_TEACHING_ORDER[path];
  const lessons = lessonsInPath(path);
  return [
    ...order.map((id) => lessons.find((l) => l.id === id)).filter((l): l is CurriculumLevel => !!l),
    ...lessons.filter((l) => !order.includes(l.id)),
  ];
}
const TAUGHT_BY_PATH = Object.fromEntries(PATHS.map((p) => [p.id, taughtIn(p.id)])) as Record<PathId, CurriculumLevel[]>;

/** Ear-training lessons in teaching order. */
export const TAUGHT: CurriculumLevel[] = TAUGHT_BY_PATH.ear;

export function isProLesson(level: CurriculumLevel): boolean {
  return level.tier === 'pro';
}

/** The lesson can only be answered by singing into the microphone. */
export function isSingOnlyLevel(level: CurriculumLevel): boolean {
  return level.responseModes?.length === 1 && level.responseModes[0] === 'sing';
}

/** Effective prerequisites for a level — Pro prereqs are skipped for free users
 *  so a free learner is never gated by something they're not allowed to play. */
function effectivePrereqs(level: CurriculumLevel, isPro: boolean): string[] {
  const raw = level.prerequisites ?? [];
  if (isPro) return raw;
  const byId = new Map(CURRICULUM.map(l => [l.id, l]));
  return raw.filter(id => {
    const pre = byId.get(id);
    return !pre || !isProLesson(pre);
  });
}

/**
 * How "Continue" and "Next lesson" treat the singing lessons. `skipSinging` leaves them out;
 * `singingFirst` (someone who came to sing) offers the next singing lesson they can start
 * before anything else, and the usual order once none is left. Without it a learner who
 * chose "sing in tune" was sent to Higher or Lower after their first lesson, and to four
 * listening lessons after Find Home; most left.
 */
export interface PathPrefs { skipSinging?: boolean; singingFirst?: boolean; path?: PathId }

export function getCurrentLevel(
  completedLevels: string[],
  isPro: boolean = true,
  opts: PathPrefs = {},
): CurriculumLevel {
  const TAUGHT = TAUGHT_BY_PATH[opts.path ?? DEFAULT_PATH];
  const done = new Set(completedLevels);
  const skipped = (level: CurriculumLevel) => Boolean(opts.skipSinging) && isSingOnlyLevel(level);
  const candidates = TAUGHT.filter(level => {
    if (done.has(level.id) || skipped(level)) return false;
    if (!isPro && isProLesson(level)) return false; // free user "current lesson" cursor skips Pro lessons
    return isLevelUnlocked(level, completedLevels, { isPro });
  });
  if (opts.singingFirst && !opts.skipSinging) {
    // Only the singing lessons before it count here: someone who came to sing and opened
    // Match the Pitch from a link hasn't done Higher or Lower, and needn't.
    const byId = new Map(CURRICULUM.map(l => [l.id, l]));
    const singing = TAUGHT.find(level =>
      isSingOnlyLevel(level) && !done.has(level.id) && (isPro || !isProLesson(level))
      && effectivePrereqs(level, isPro).every(id => done.has(id) || !isSingOnlyLevel(byId.get(id) ?? level)));
    if (singing) return singing;
  }
  if (candidates.length > 0) return candidates[0];
  const nextAny = TAUGHT.find(level => !done.has(level.id) && !skipped(level) && (isPro || !isProLesson(level)));
  if (nextAny) return nextAny;
  // Everything available is done. On the free plan, stay on the last free lesson rather
  // than pointing at a Pro one.
  const lastAvailable = [...TAUGHT].reverse().find(level => isPro || !isProLesson(level));
  return lastAvailable ?? TAUGHT[TAUGHT.length - 1];
}

/**
 * "Next lesson" after finishing `afterId`: the next lesson after it in its course's teaching
 * order that the learner can start and hasn't passed. Only past the end of the course does
 * it fall back to the earliest unfinished lesson. So a lesson someone skipped stays on the
 * path, but doesn't hijack "next" after every lesson they finish.
 */
export function getNextLessonAfter(
  afterId: string,
  completedLevels: string[],
  isPro: boolean = true,
  opts: PathPrefs = {},
): CurriculumLevel {
  const TAUGHT_HERE = TAUGHT_BY_PATH[opts.path ?? DEFAULT_PATH];
  const done = new Set(completedLevels);
  const from = TAUGHT_HERE.findIndex((level) => level.id === afterId);
  const ahead = from < 0 ? [] : TAUGHT_HERE.slice(from + 1);
  const open = (level: CurriculumLevel) =>
    !done.has(level.id)
    && !(opts.skipSinging && isSingOnlyLevel(level))
    && (isPro || !isProLesson(level))
    && isLevelUnlocked(level, completedLevels, { isPro });
  // A singer is offered the next singing lesson they can start, wherever it is.
  if (opts.singingFirst && !opts.skipSinging) {
    const sing = ahead.find((level) => isSingOnlyLevel(level) && open(level));
    if (sing) return sing;
    const anySing = getCurrentLevel(completedLevels, isPro, opts);
    if (isSingOnlyLevel(anySing) && open(anySing)) return anySing;
  }
  const next = ahead.find(open);
  return next ?? getCurrentLevel(completedLevels, isPro, opts);
}

export function canUnlockNextLevel(currentLevelId: string, accuracy: number): boolean {
  const currentLevel = CURRICULUM.find(level => level.id === currentLevelId);
  if (!currentLevel) return false;
  return accuracy >= currentLevel.unlockRequirement;
}

export function isLevelUnlocked(
  level: CurriculumLevel,
  completedLevels: string[],
  opts: { unlockAll?: boolean; isPro?: boolean } = {},
): boolean {
  if (opts.unlockAll) return true;
  const prereqs = effectivePrereqs(level, opts.isPro ?? true);
  if (prereqs.length === 0) return true;
  const done = new Set(completedLevels);
  return prereqs.every(id => done.has(id));
}

export function getUnlockedLevels(
  completedLevels: string[],
  opts: { unlockAll?: boolean; isPro?: boolean } = {},
): CurriculumLevel[] {
  const done = new Set(completedLevels);
  return CURRICULUM.filter(
    level => !done.has(level.id) && isLevelUnlocked(level, completedLevels, opts),
  );
}

export function getDisplayName(item: string): string {
  // Reading and fretboard items and answers: notes, keys, clefs, fret positions.
  const visual = visualLabel(item);
  if (visual) return visual;
  // Hand-curated labels for items that don't snake-case cleanly into a nice display string.
  const SPECIAL: Record<string, string> = {
    // Cadences
    authentic: 'Authentic (V→I)',
    plagal: 'Plagal (IV→I)',
    half: 'Half (→V)',
    deceptive: 'Deceptive (V→vi)',
    // Inversions
    root: 'Root',
    first: '1st inv',
    second: '2nd inv',
    third: '3rd inv',
    // Progressions
    I_V_vi_IV: 'I — V — vi — IV',
    vi_IV_I_V: 'vi — IV — I — V',
    I_vi_IV_V: 'I — vi — IV — V',
    I_IV_V_I: 'I — IV — V — I',
    ii_V_I_major: 'ii — V — I',
    ii_V_i_minor: 'iiø — V — i (minor)',
    V_of_V: 'V/V (→V)',
    V_of_vi: 'V/vi (→vi)',
    V_of_ii: 'V/ii (→ii)',
    V_of_IV: 'V/IV (→IV)',
    stay_in_key: 'Stayed in key',
    modulation_to_V: 'Modulated up a 5th',
    modulation_to_vi: 'Modulated to relative minor',
    // Jazz extensions
    '9': '9',
    '11': '11',
    '13': '13',
    '7b9': '7♭9',
    '7s9': '7♯9',
    '7s11': '7♯11',
    '7b13': '7♭13',
    // Borrowed chords
    iv: '♭iv (borrowed)',
    bIII: '♭III (borrowed)',
    bVI: '♭VI (borrowed)',
    bVII: '♭VII (borrowed)',
    bII: '♭II (Neapolitan)',
    // Voicings
    closed: 'Closed',
    drop2: 'Drop-2',
    quartal: 'Quartal',
    upper_structure: 'Upper structure',
    // Rhythm — subdivisions
    eighths: '8ths',
    sixteenths: '16ths',
    triplets: 'Triplets',
    dotted: 'Dotted',
    // Rhythm — meters
    '2/4': '2/4',
    '3/4': '3/4',
    '4/4': '4/4',
    '6/8': '6/8',
    '5/4': '5/4',
    // Rhythm — same/different
    same: 'Same',
    different: 'Different',
  };
  if (SPECIAL[item]) return SPECIAL[item];
  // Convert snake_case to Title Case
  return item
    .split('_')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}
