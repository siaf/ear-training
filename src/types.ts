// Core types for the ear training application

import type { VisualKind, VisualPrompt } from './notation/prompt';
import type { ClefId } from './notation/theory';
import type { SameDiffChange } from './lib/rhythmPatterns';


export type IntervalType = 
  | 'minor_2nd' | 'major_2nd' 
  | 'minor_3rd' | 'major_3rd' 
  | 'perfect_4th' | 'tritone' | 'perfect_5th' 
  | 'minor_6th' | 'major_6th' 
  | 'minor_7th' | 'major_7th' 
  | 'octave';

export type TriadType = 
  | 'major' | 'minor' 
  | 'diminished' | 'augmented';

export type SeventhChordType = 
  | 'major_7' | 'minor_7' | 'dominant_7' 
  | 'half_diminished_7' | 'diminished_7' 
  | 'minor_major_7' | 'augmented_major_7';

export type ModeType = 
  | 'ionian' | 'dorian' | 'phrygian' | 'lydian' 
  | 'mixolydian' | 'aeolian' | 'locrian';

export type ScaleDegreeType = 
  | '1' | '2' | '3' | '4' | '5' | '6' | '7';

export type ScaleDegreeContext =
  | 'major' | 'natural_minor' | 'major_triads' | 'minor_triads' | 'major_7ths' | 'minor_7ths';

export type QuestionType =
  | 'interval' | 'triad' | 'seventh_chord' | 'mode' | 'scale_degree' | 'acoustic'
  | 'cadence' | 'inversion' | 'progression'
  | 'chord_extension' | 'borrowed_chord' | 'voicing'
  | 'rhythm'
  | 'melodic_dictation'
  // Visual lessons (Read Music and Guitar paths): the question is something to look at,
  // a staff or a fretboard, not something to hear. See src/notation/.
  | 'reading'
  | 'fretboard';

// Rhythm sub-kinds. Each maps to a different audio playback shape + answer space + UI input mode.
export type RhythmKind = 'same_diff' | 'tap_back' | 'subdivision' | 'meter' | 'dictation';

// Time signatures the meter level distinguishes between.
export type MeterLabel = '2/4' | '3/4' | '4/4' | '6/8' | '5/4';
// Subdivision labels.
export type SubdivisionLabel = 'eighths' | 'sixteenths' | 'triplets' | 'dotted';

// Cadence labels — what the four-chord progression resolves to.
export type CadenceType = 'authentic' | 'plagal' | 'half' | 'deceptive';

// Inversion positions. 'third' is only valid for 7th chords.
export type InversionPosition = 'root' | 'first' | 'second' | 'third';
export type InversionKind = 'triad' | 'seventh';

// Voicing types for jazz_harmony segment.
export type VoicingType = 'closed' | 'drop2' | 'quartal' | 'upper_structure';

// Jazz extensions / alterations on a target diatonic chord (usually V).
export type ExtensionLabel = '9' | '11' | '13' | '7b9' | '7s9' | '7s11' | '7b13';

// Borrowed chords drawn from the parallel minor (in a major key).
export type BorrowedChordLabel = 'iv' | 'bIII' | 'bVI' | 'bVII' | 'bII';

export type AcousticKind = 'same_diff' | 'beating' | 'higher_lower' | 'consonance' | 'match_pitch' | 'sing_sequence' | 'sing_tonic';

export type DiatonicScale = 'major' | 'natural_minor';

export type IntervalDirection = 'ascending' | 'descending';
export type IntervalPresentation = 'harmonic' | 'melodic';

export type ResponseMode = 'select' | 'sing' | 'tap' | 'grid' | 'sequence' | 'tap_staff' | 'tap_fret' | 'tap_rhythm';

export interface Question {
  id: string;
  type: QuestionType;
  correctAnswer: string; // What the user should click (bucket name if grouped, else same as itemType)
  itemType: string; // What was actually played (e.g. scale degree '5', interval 'major_3rd')
  rootNote: string;
  playedNotes: string[];
  timestamp: number;
  context?: ScaleDegreeContext; // For scale degree questions
  overTonicChord?: boolean; // Scale degree played over the home chord (from the lesson), so Replay sounds the same
  clearOfChord?: boolean; // With overTonicChord: the note never doubles a pitch of the chord (from the lesson)
  afterHalfCadence?: boolean; // Scale degree played after chords that stop on V (from the lesson), so Replay sounds the same
  rampStep?: 1 | 2 | 3; // Lessons in steps (src/lib/stabilityRamp.ts): which step asked it, so Replay, feedback and the labels match
  rampMove?: 'up' | 'down'; // The step changed just before this question
  intervalDirection?: IntervalDirection; // For interval questions
  intervalPresentation?: IntervalPresentation; // For interval questions
  acousticKind?: AcousticKind; // For acoustic questions
  acousticSemis?: number; // Frozen semitone interval for higher_lower / consonance so replay matches the original.
  responseMode?: ResponseMode; // Defaults to 'select'.
  targetNotes?: string[]; // Notes the user must sing (for responseMode='sing'). Defaults to playedNotes.
  // --- Rhythm questions ---
  rhythmKind?: RhythmKind; // Sub-kind of a 'rhythm' question.
  rhythmBpm?: number; // BPM the pattern was played at (also used for tap-back grading).
  targetOnsets?: number[]; // For tap_back: expected beat-position onsets in fractional beats (0..N). User taps timed against these.
  targetGrid?: boolean[]; // For dictation: 16-cell on/off pattern (1 bar of 16th notes).
  rhythmPair?: { a: number[]; b: number[] }; // For same_diff: both patterns, so Replay plays the same question.
  // --- Melodic dictation ---
  melodySteps?: number[]; // Scale steps from the tonic (see src/lib/melody.ts), kept so Replay plays the same melody.
  melodyScale?: DiatonicScale;
  // --- Visual lessons ---
  visual?: VisualPrompt; // What to draw, and for tap answers, where counts as right.
}

export interface Answer {
  questionId: string;
  userAnswer: string;
  correctAnswer: string;
  fullDescription: string; // e.g., "C minor", "F# major_7"
  isCorrect: boolean;
  timestamp: number;
  responseTime: number;
  // Enhanced tracking
  itemType: string; // e.g., "major_3rd", "minor", "ionian"
  scaleDegree?: number; // 0-6 for which scale degree this was played from
  rootNote: string; // The root note of the scale context
  questionType: QuestionType; // interval, triad, scale_degree, etc.
  intervalDirection?: IntervalDirection; // For interval questions
  intervalPresentation?: IntervalPresentation; // For interval questions
}

export interface SessionStats {
  totalQuestions: number;
  correctAnswers: number;
  accuracy: number;
  currentStreak: number;
  bestStreak: number;
  results: boolean[]; // per-question correctness in order
  weaknesses: WeaknessReport[];
  scaleDegreeWeaknesses?: ScaleDegreeWeakness[];
  intervalWeaknesses?: IntervalWeakness[];
  confusionMatrix?: ConfusionPair[];
}

export interface WeaknessReport {
  item: string; // specific interval, chord, or mode
  attempts: number;
  correct: number;
  accuracy: number;
}

export interface ScaleDegreeWeakness {
  degree: number; // 0-6 for scale degrees 1-7
  attempts: number;
  correct: number;
  accuracy: number;
  context: string; // e.g., "intervals from V", "triads on ii"
}

export interface IntervalWeakness {
  interval: string; // e.g., "major_3rd"
  direction?: IntervalDirection;
  presentation?: IntervalPresentation;
  attempts: number;
  correct: number;
  accuracy: number;
  context: string; // e.g., "Ascending Major 3rd (Melodic)"
}

export interface ConfusionPair {
  mistook: string; // What they thought it was
  actuallyWas: string; // What it actually was
  count: number; // How many times this confusion happened
}

/** The separate courses a learner can pick between. Each has its own sections and teaching order. */
export type PathId = 'ear' | 'read' | 'guitar' | 'rhythm' | 'theory' | 'history';

export interface CurriculumLevel {
  id: string;
  name: string;
  type: QuestionType;
  items: string[];
  unlockRequirement: number; // accuracy percentage to unlock next level
  description: string;
  scaleDegrees?: number[]; // Optional: restrict to specific scale degrees (0-6 for I-VII)
  context?: ScaleDegreeContext; // For scale degree questions
  segmentId: string; // Which segment/section this level belongs to
  intervalDirection?: IntervalDirection; // For interval lessons
  intervalPresentation?: IntervalPresentation; // For interval lessons (harmonic vs melodic)
  acousticKind?: AcousticKind; // For acoustic lessons
  prerequisites?: string[]; // Lesson IDs that must be completed. Omit/empty = always unlocked.
  tier?: 'pro'; // Omit = free. 'pro' = Pro-only lesson. Free users see it with a PRO badge but it never blocks downstream lesson unlocks for them.
  maxQuestions?: number; // Total questions in a session. Defaults depend on lesson type (15 tonal / 8 non-tonal).
  questionsPerKey?: number; // Questions per key block. Ignored when establishTonality is false.
  establishTonality?: boolean; // Explicit override. Defaults to true for pitch lessons, false for non-tonal acoustic kinds (same_diff, beating, higher_lower, consonance, match_pitch).
  intro?: LessonIntro; // Optional override — falls back to a type-based default. Single page or sequence of pages.
  // What plays before each key block to establish the tonal frame.
  //   'scale'             — major scale up & down (current default for tonal lessons).
  //   'cadence'           — I–IV–V–I (Krumhansl establishes a key faster than a scale alone).
  //   'cadence_then_scale'— cadence followed by scale; strongest priming, useful for scale-degree drills.
  //   'drone'             — sustained tonic; for advanced/transfer drills.
  //   'none'              — no primer (self-keyed lessons or non-tonal).
  // Defaults: 'scale' for tonal lessons; 'none' for non-tonal acoustic / rhythm / self-keyed types.
  primerKind?: 'scale' | 'cadence' | 'cadence_then_scale' | 'drone' | 'none';
  itemGroups?: Record<string, string[]>; // Bucket items into answer groups, e.g. { stable: ['1','3','5'], unstable: ['2','4','6','7'] }
  overTonicChord?: boolean; // scale_degree lessons: hold the home chord under each note, and after a wrong answer play the note resolving (src/lib/stability.ts).
  stabilityRamp?: boolean; // With overTonicChord: start on tunes, then the note alone, then over the chord (src/lib/stabilityRamp.ts). Passing needs the last step.
  clearOfChord?: boolean; // With overTonicChord: every note in the octave above the chord (2–7 above the tonic, 1 at the octave), so none doubles a chord pitch and none sits lower than the rest (src/lib/stabilityRamp.ts).
  itemSteps?: { items: string[]; line: string }[]; // Lessons in steps by note: each step asks its own items, three right moves up, two wrong back (src/lib/stabilityRamp.ts). Passing needs the last step.
  afterHalfCadence?: boolean; // scale_degree lessons: every question plays chords that stop on V (I–IV–ii–V), then the note, so the key is set each time. After a miss the note walks home.
  balanceGroups?: boolean; // With itemGroups: ask each answer equally often, however many items it has (Is It the Tonic?: tonic half the time).
  noDrone?: boolean; // The drone setting stays silent in this lesson: it holds the tonic, which would give the answer away.
  detour?: string; // A lesson to offer instead after a second failed attempt, one that doesn't need this one. If the learner has done it already, it's offered as a round of practice before trying again.
  brokenFirst?: boolean; // Harmonic intervals in two steps: first one note, the other, then both; then together only (src/lib/stabilityRamp.ts). Passing needs step 2.
  responseModes?: ResponseMode[]; // Allowed response modes for prompts in this level. Defaults to ['select']. e.g. ['sing'] = pure sing-back, ['select','sing'] = mixed.
  singProbability?: number; // When responseModes includes both, probability (0..1) that a prompt is sing-mode. Defaults to 0.5.
  singAcceptAnyOctave?: boolean; // Sing mode: accept any octave of the target note. Defaults to true (easier); set false when octave accuracy is part of the drill.
  singToleranceCents?: number; // Sing mode: ± cents considered in tune. Defaults to 50. Tighten for harder lessons.
  singHoldMs?: number; // Sing mode: how long the user must stay in tune before the note counts. Defaults to 900ms.
  singPerNoteHoldMs?: number; // Sing-sequence mode: hold per note before advancing. Defaults to 250ms.
  // Sing-sequence configuration — diatonic.
  sequenceShape?: number[]; // Scale-step offsets from the start degree. e.g. [0, 1, 0, -1, 0] = up-step, back, down-step, back.
  sequenceScale?: DiatonicScale; // Scale to walk. Defaults to 'major'.
  sequenceKeyRoot?: string; // Tonic of the key, e.g. 'C'. Defaults to 'C'.
  sequenceTransposeStep?: number; // Scale-steps the tune's first note climbs per question within a key, starting from home each new key. Defaults to 0: every question starts on home.
  // --- Cadences / progressions / jazz harmony ---
  cadenceMode?: 'major' | 'minor'; // For type='cadence'. Defaults to 'major'.
  inversionKind?: InversionKind; // For type='inversion'. Defaults to 'triad'.
  inversionQualities?: string[]; // Triad / 7th qualities to randomize over for inversion drills. Defaults to ['major'] for triads, ['dominant_7'] for sevenths.
  voicingChord?: 'maj7' | 'm7' | '7'; // For type='voicing' — chord whose voicing varies. Defaults to 'maj7'.
  extensionTarget?: 'I' | 'IV' | 'V' | 'ii'; // For type='chord_extension' — which diatonic chord receives the extension. Defaults to 'V'.
  // --- Rhythm levels ---
  rhythmKind?: RhythmKind; // Sub-kind for type='rhythm'.
  // Melodic dictation: how melodies are made, and in which scale. See src/lib/melody.ts.
  melodyRules?: {
    length: number;
    range: [number, number];
    maxLeap: number;
    startDegrees: number[];
    endDegrees: number[];
  };
  melodyScale?: DiatonicScale;
  rhythmBpm?: number; // Default BPM. Defaults to 100.
  rhythmChanges?: SameDiffChange[]; // For same_diff: the kinds of difference it asks (see sameDiffPair). Defaults to the easy ones.
  rhythmTapToleranceMs?: number; // ± ms a tap can fall around a target onset. Defaults to 130 ms (forgiving for first lessons).
  rhythmPassScore?: number; // 0..1 grader threshold to count as correct. Defaults to 0.7 (tap), 1.0 (grid).
  // --- Visual lessons (type 'reading' | 'fretboard'). Items name what is shown; see src/notation/questions.ts. ---
  visualKind?: VisualKind;
  clefs?: ClefId[]; // Clefs to draw the question in, where the item doesn't say.
  grandStaff?: boolean; // Draw treble and bass together, joined by a brace.
  inversions?: boolean; // Chord drills: show inversions as well as root position.
  allowAccidentals?: boolean; // Interval / chord drills: roots and notes may have sharps and flats.
  fretRootStrings?: number[]; // Guitar: strings the root (or a chord's lowest note) may sit on. 0 = low E.
  neck?: 'guitar' | 'bass'; // Fretboard lessons: which instrument's neck. Omitted = guitar.
  rhythmPool?: string[]; // Rhythm path: the rhythms a lesson draws from, in src/rhythm/model.ts notation ('q e e h').
  rhythmTime?: string; // Rhythm path: time signature, '4/4' by default.
  metronome?: boolean; // Rhythm path: keep clicking through the bar while the learner taps.
  keys?: string[]; // Theory path: major keys to pick from ('Bb' style).
  ensemble?: 'quartet' | 'orchestra' | 'orchestra_transposed'; // Score reading: which instruments.
}

export type Mascot = 'fable' | 'noir' | 'major' | 'pulse';
export type MascotExpression = 'portrait' | 'content' | 'curious' | 'excited' | 'happy' | 'laugh' | 'listening';

export interface LessonIntroCopy {
  idea: string; // What the skill is.
  purpose: string; // Why it matters.
  expectation: string; // What the user will do in this session.
  mascot?: Mascot;
  expression?: MascotExpression;
  // A picture that teaches, shown instead of the mascot: here, a guitar neck with
  // labelled dots (s = string, 0 = low E; f = fret). String names show on it.
  figure?: { neck: Array<{ s: number; f: number; label: string; root?: boolean }>; focusFret?: number; stringNames?: string[]; bass?: boolean };
  /** A rhythm to show with its counts, in src/rhythm/model.ts notation. */
  rhythmFigure?: { src: string; time?: string };
}

// Intros can be a single page or a short sequence. Each page can vary its mascot.
export type LessonIntro = LessonIntroCopy | LessonIntroCopy[];

export interface CurriculumSegment {
  id: string;
  pathId?: PathId; // Omitted = 'ear', the original ear-training path.
  name: string;
  description: string;
  icon: string; // Emoji or icon identifier
  color: string; // Tailwind color class (e.g., 'purple', 'blue', 'green')
  levels: CurriculumLevel[];
}

export interface UserProgress {
  currentLevelId: string;
  completedLevels: string[];
  sessionHistory: SessionStats[];
}
