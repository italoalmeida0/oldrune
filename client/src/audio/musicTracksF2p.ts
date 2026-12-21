/**
 * 16 Additional Original Retro 2007 Fantasy Baroque MIDI-SoundFont Compositions ("Open OldRune").
 * Completes the full 100% Free-to-Play Gielinor Soundtrack (32 F2P unlockable tracks total):
 * Book of Spells, Vision of the Spire, Varrock Gardens, Palace of Varrock, Edgeville Twilight,
 * Long Way Home, Karamja Shores, Depths Below, Sands of Glory, Vaults of Security, Runic Sanctum,
 * Draynor Crossroads, Halls of the Dwarves, Goblin Squabble, Scorpion Canyon & Ancient Halls!
 * Zero external dependencies — pure procedural baroque MIDI synthesis.
 */

import type {
  MusicTrackData,
  NoteEvent,
  PercussionEvent,
} from './musicTracks';

function melody(
  startBeat: number,
  steps: ReadonlyArray<readonly [string | null, number, number?]>,
  defaultVel = 0.82,
  legato = 0.94,
): NoteEvent[] {
  const out: NoteEvent[] = [];
  let cursor = startBeat;
  for (const [note, dur, vel] of steps) {
    if (note !== null) {
      out.push({
        beat: cursor,
        dur: Math.max(0.05, dur * legato),
        note,
        vel: vel ?? defaultVel,
      });
    }
    cursor += dur;
  }
  return out;
}

function arpeggio(
  startBeat: number,
  totalDur: number,
  chordNotes: readonly string[],
  stepDur = 0.5,
  pattern: readonly number[] = [0, 1, 2, 3, 2, 1, 2, 3],
  baseVel = 0.65,
): NoteEvent[] {
  const out: NoteEvent[] = [];
  const count = Math.round(totalDur / stepDur);
  for (let i = 0; i < count; i++) {
    const idx = pattern[i % pattern.length] % chordNotes.length;
    const accent = i % 4 === 0 ? 1.0 : i % 2 === 0 ? 0.86 : 0.72;
    out.push({
      beat: startBeat + i * stepDur,
      dur: stepDur * 1.35,
      note: chordNotes[idx],
      vel: baseVel * accent,
    });
  }
  return out;
}

function padChord(
  startBeat: number,
  dur: number,
  chordNotes: readonly string[],
  vel = 0.52,
): NoteEvent[] {
  return chordNotes.map((note) => ({
    beat: startBeat,
    dur: Math.max(0.2, dur - 0.08),
    note,
    vel,
  }));
}

function durationFromBeats(totalBeats: number, bpm: number): number {
  return Number(((totalBeats * 60) / bpm).toFixed(2));
}

// ===========================================================================
// 19. BOOK OF SPELLS — C minor / Eb major arcane celesta, harp & flute (36.9s)
// ===========================================================================
export function buildBookOfSpells(): MusicTrackData {
  const bpm = 104;
  const beatsPerBar = 4;
  const totalBeats = 64; // 16 bars

  const bars: ReadonlyArray<{ chord: readonly string[]; bass: string; pad: readonly string[] }> = [
    { chord: ['C4', 'Eb4', 'G4', 'C5'], bass: 'C2', pad: ['C3', 'G3', 'Eb4'] },
    { chord: ['Bb3', 'D4', 'F4', 'Bb4'], bass: 'Bb1', pad: ['Bb2', 'F3', 'D4'] },
    { chord: ['Ab3', 'C4', 'Eb4', 'Ab4'], bass: 'Ab1', pad: ['Ab2', 'Eb3', 'C4'] },
    { chord: ['G3', 'B3', 'D4', 'G4'], bass: 'G1', pad: ['G2', 'D3', 'B3'] },
    { chord: ['C4', 'Eb4', 'G4', 'C5'], bass: 'C2', pad: ['C3', 'G3', 'Eb4'] },
    { chord: ['F3', 'Ab3', 'C4', 'F4'], bass: 'F2', pad: ['F2', 'C3', 'Ab3'] },
    { chord: ['D3', 'F3', 'Ab3', 'D4'], bass: 'D2', pad: ['D3', 'Ab3', 'F4'] },
    { chord: ['G3', 'B3', 'D4', 'G4'], bass: 'G1', pad: ['G2', 'D3', 'B3'] },
    // Section B — luminous Eb major spellbook bloom
    { chord: ['Eb4', 'G4', 'Bb4', 'Eb5'], bass: 'Eb2', pad: ['Eb3', 'Bb3', 'G4'] },
    { chord: ['Bb3', 'D4', 'F4', 'Bb4'], bass: 'Bb1', pad: ['Bb2', 'F3', 'D4'] },
    { chord: ['C4', 'Eb4', 'G4', 'C5'], bass: 'C2', pad: ['C3', 'G3', 'Eb4'] },
    { chord: ['G3', 'Bb3', 'D4', 'G4'], bass: 'G1', pad: ['G2', 'D3', 'Bb3'] },
    { chord: ['Ab3', 'C4', 'Eb4', 'Ab4'], bass: 'Ab1', pad: ['Ab2', 'Eb3', 'C4'] },
    { chord: ['Eb4', 'G4', 'Bb4', 'Eb5'], bass: 'Eb2', pad: ['Eb3', 'Bb3', 'G4'] },
    { chord: ['F3', 'Ab3', 'C4', 'F4'], bass: 'F2', pad: ['F2', 'C3', 'Ab3'] },
    { chord: ['G3', 'B3', 'D4', 'G4'], bass: 'G1', pad: ['G2', 'D3', 'B3'] },
  ];

  const harpNotes: NoteEvent[] = [];
  const pizzNotes: NoteEvent[] = [];
  const bassNotes: NoteEvent[] = [];
  const hits: PercussionEvent[] = [];

  bars.forEach((bar, i) => {
    const b = i * 4;
    harpNotes.push(...arpeggio(b, 4, bar.chord, 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.64));
    pizzNotes.push(
      { beat: b + 0.0, dur: 0.4, note: bar.pad[0], vel: 0.58 },
      { beat: b + 1.0, dur: 0.35, note: bar.pad[1], vel: 0.48 },
      { beat: b + 2.0, dur: 0.4, note: bar.pad[2], vel: 0.56 },
      { beat: b + 3.0, dur: 0.35, note: bar.pad[1], vel: 0.46 },
    );
    bassNotes.push(
      { beat: b + 0.0, dur: 1.85, note: bar.bass, vel: 0.72 },
      { beat: b + 2.0, dur: 1.85, note: bar.bass, vel: 0.62 },
    );
    if (i % 2 === 0) {
      hits.push({ beat: b + 0.0, kind: 'triangle_bell', note: 'G6', vel: 0.36 });
    }
    if (i === 7 || i === 15) {
      hits.push({ beat: b + 3.0, kind: 'triangle_bell', note: 'C7', vel: 0.42 });
    }
  });

  const celestaLead = melody(0, [
    // Section A
    ['G5', 1.0, 0.84], ['Eb5', 0.5, 0.78], ['C5', 0.5, 0.76], ['D5', 1.0, 0.82], ['Eb5', 1.0, 0.84],
    ['F5', 1.5, 0.86], ['D5', 0.5, 0.78], ['Bb4', 2.0, 0.8],
    ['C5', 1.0, 0.82], ['Eb5', 0.5, 0.8], ['Ab5', 0.5, 0.88], ['G5', 1.0, 0.86], ['Eb5', 1.0, 0.8],
    ['D5', 2.0, 0.84], ['B4', 1.5, 0.78], [null, 0.5],
    ['C5', 0.5, 0.8], ['Eb5', 0.5, 0.82], ['G5', 1.0, 0.88], ['C6', 1.0, 0.92], ['Bb5', 1.0, 0.86],
    ['Ab5', 1.5, 0.88], ['G5', 0.5, 0.82], ['F5', 2.0, 0.82],
    ['Ab5', 1.0, 0.86], ['F5', 1.0, 0.82], ['D5', 1.0, 0.8], ['F5', 1.0, 0.82],
    ['G5', 2.5, 0.88], [null, 1.5],
    // Section B
    ['Bb5', 1.5, 0.9], ['G5', 0.5, 0.84], ['Eb5', 1.0, 0.82], ['G5', 1.0, 0.86],
    ['F5', 1.5, 0.86], ['D5', 0.5, 0.8], ['Bb4', 2.0, 0.8],
    ['G5', 1.0, 0.86], ['Eb5', 1.0, 0.82], ['C5', 1.0, 0.8], ['Eb5', 1.0, 0.84],
    ['D5', 1.5, 0.84], ['G5', 0.5, 0.84], ['Bb5', 2.0, 0.88],
    ['C6', 1.5, 0.92], ['Ab5', 0.5, 0.86], ['Eb5', 1.0, 0.82], ['C5', 1.0, 0.8],
    ['Bb5', 1.5, 0.88], ['G5', 0.5, 0.84], ['Eb5', 2.0, 0.84],
    ['Ab5', 1.0, 0.86], ['F5', 1.0, 0.82], ['Eb5', 1.0, 0.8], ['D5', 1.0, 0.82],
    ['D5', 1.5, 0.84], ['B4', 0.5, 0.8], ['G4', 2.0, 0.78],
  ]);

  const fluteCounter = melody(0, [
    [null, 2.0], ['C5', 1.0, 0.64], ['G4', 1.0, 0.6],
    ['D5', 2.0, 0.68], ['F5', 2.0, 0.66],
    ['Eb5', 2.0, 0.68], ['C5', 2.0, 0.64],
    ['G4', 1.5, 0.62], ['B4', 0.5, 0.64], ['D5', 2.0, 0.68],
    ['Eb5', 2.0, 0.7], ['G5', 2.0, 0.74],
    ['F5', 2.0, 0.7], ['C5', 2.0, 0.66],
    ['F5', 2.0, 0.7], ['Ab5', 2.0, 0.72],
    ['G5', 2.0, 0.74], ['D5', 2.0, 0.66],
    // Section B
    ['G5', 2.0, 0.74], ['Bb5', 2.0, 0.78],
    ['F5', 2.0, 0.72], ['D5', 2.0, 0.66],
    ['Eb5', 2.0, 0.72], ['G5', 2.0, 0.74],
    ['D5', 2.0, 0.7], ['G5', 2.0, 0.74],
    ['Ab5', 2.0, 0.76], ['Eb5', 2.0, 0.7],
    ['G5', 2.0, 0.74], ['Bb5', 2.0, 0.76],
    ['C5', 1.0, 0.68], ['F5', 1.0, 0.72], ['Ab5', 2.0, 0.74],
    ['G5', 2.5, 0.76], [null, 1.5],
  ]);

  return {
    id: 'book_of_spells',
    name: 'Book of Spells',
    zone: 'Lumbridge West / Magic Path',
    unlockHint: 'Unlocked west of Lumbridge Castle & along the Magic path',
    scope: 'f2p',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Enchanting C-minor/Eb-major baroque celesta, harp arpeggios, and warm flute counterpoint.',
    channels: [
      { voice: 'celesta', pan: 0.14, gain: 0.88, notes: celestaLead },
      { voice: 'flute', pan: -0.18, gain: 0.78, notes: fluteCounter },
      { voice: 'harp', pan: 0.24, gain: 0.8, notes: harpNotes },
      { voice: 'pizzicato', pan: -0.26, gain: 0.7, notes: pizzNotes },
      { voice: 'bass', pan: -0.05, gain: 0.76, notes: bassNotes },
    ],
    percussion: { pan: 0.1, gain: 0.55, hits },
  };
}

// ===========================================================================
// 20. VISION ("Vision of the Spire") — A minor/C major 3/4 Wizards' Tower waltz (33.75s)
// ===========================================================================
export function buildVision(): MusicTrackData {
  const bpm = 96;
  const beatsPerBar = 3;
  const totalBeats = 54; // 18 bars of 3/4

  const waltzBars: ReadonlyArray<{ chord: readonly string[]; pad: readonly string[]; bass: string }> = [
    { chord: ['A3', 'E4', 'A4', 'C5'], pad: ['A3', 'C4', 'E4'], bass: 'A2' },
    { chord: ['G3', 'D4', 'G4', 'B4'], pad: ['G3', 'B3', 'D4'], bass: 'G2' },
    { chord: ['F3', 'C4', 'F4', 'A4'], pad: ['F3', 'A3', 'C4'], bass: 'F2' },
    { chord: ['E3', 'B3', 'E4', 'G#4'], pad: ['E3', 'G#3', 'B3'], bass: 'E2' },
    { chord: ['A3', 'E4', 'A4', 'C5'], pad: ['A3', 'C4', 'E4'], bass: 'A2' },
    { chord: ['D3', 'A3', 'D4', 'F4'], pad: ['D3', 'F3', 'A3'], bass: 'D2' },
    { chord: ['E3', 'B3', 'E4', 'G4'], pad: ['E3', 'G3', 'B3'], bass: 'E2' },
    { chord: ['A3', 'E4', 'A4', 'C5'], pad: ['A3', 'C4', 'E4'], bass: 'A2' },
    { chord: ['E3', 'B3', 'E4', 'G#4'], pad: ['E3', 'G#3', 'B3'], bass: 'E2' },
    // Section B — soaring C major spire vista
    { chord: ['C4', 'G4', 'C5', 'E5'], pad: ['C4', 'E4', 'G4'], bass: 'C2' },
    { chord: ['G3', 'D4', 'G4', 'B4'], pad: ['G3', 'B3', 'D4'], bass: 'G2' },
    { chord: ['A3', 'E4', 'A4', 'C5'], pad: ['A3', 'C4', 'E4'], bass: 'A2' },
    { chord: ['E3', 'B3', 'E4', 'G4'], pad: ['E3', 'G3', 'B3'], bass: 'E2' },
    { chord: ['F3', 'C4', 'F4', 'A4'], pad: ['F3', 'A3', 'C4'], bass: 'F2' },
    { chord: ['C4', 'G4', 'C5', 'E5'], pad: ['C4', 'E4', 'G4'], bass: 'C2' },
    { chord: ['D3', 'A3', 'D4', 'F4'], pad: ['D3', 'F3', 'A3'], bass: 'D2' },
    { chord: ['E3', 'B3', 'E4', 'G#4'], pad: ['E3', 'G#3', 'B3'], bass: 'E2' },
    { chord: ['A3', 'E4', 'A4', 'C5'], pad: ['A3', 'C4', 'E4'], bass: 'A2' },
  ];

  const harpNotes: NoteEvent[] = [];
  const choirNotes: NoteEvent[] = [];
  const chimeNotes: NoteEvent[] = [];
  const bassNotes: NoteEvent[] = [];

  waltzBars.forEach((bar, i) => {
    const b = i * 3;
    harpNotes.push(...arpeggio(b, 3, bar.chord, 0.5, [0, 1, 2, 3, 2, 1], 0.68));
    choirNotes.push(...padChord(b, 3, bar.pad, i >= 9 ? 0.46 : 0.36));
    bassNotes.push({ beat: b, dur: 2.85, note: bar.bass, vel: 0.66 });
    if (i % 3 === 0) {
      chimeNotes.push({ beat: b, dur: 2.4, note: bar.chord[3], vel: 0.44 });
    }
  });

  const fluteLead = melody(0, [
    ['E5', 1.5, 0.82], ['C5', 0.5, 0.76], ['A4', 1.0, 0.74],
    ['B4', 1.5, 0.8], ['G4', 0.5, 0.74], ['D5', 1.0, 0.8],
    ['C5', 1.5, 0.82], ['A4', 0.5, 0.76], ['F4', 1.0, 0.74],
    ['E4', 2.0, 0.78], ['B4', 1.0, 0.76],
    ['C5', 1.0, 0.82], ['E5', 1.0, 0.84], ['A5', 1.0, 0.88],
    ['F5', 1.5, 0.84], ['D5', 0.5, 0.78], ['A4', 1.0, 0.76],
    ['B4', 1.5, 0.8], ['G4', 0.5, 0.74], ['E4', 1.0, 0.74],
    ['A4', 2.0, 0.82], [null, 1.0],
    ['G#4', 1.5, 0.78], ['B4', 1.5, 0.82],
    // Section B
    ['E5', 1.5, 0.88], ['G5', 0.5, 0.86], ['C6', 1.0, 0.9],
    ['B5', 1.5, 0.86], ['G5', 0.5, 0.82], ['D5', 1.0, 0.8],
    ['E5', 1.5, 0.86], ['C5', 0.5, 0.8], ['A4', 1.0, 0.78],
    ['B4', 2.0, 0.8], ['G4', 1.0, 0.76],
    ['A4', 1.0, 0.82], ['C5', 1.0, 0.84], ['F5', 1.0, 0.88],
    ['E5', 1.5, 0.86], ['C5', 0.5, 0.8], ['G4', 1.0, 0.78],
    ['A4', 1.5, 0.82], ['D5', 1.5, 0.84],
    ['B4', 1.5, 0.82], ['E5', 1.5, 0.86],
    ['A4', 2.5, 0.84], [null, 0.5],
  ]);

  const celestaEcho = melody(27, [
    ['C6', 1.5, 0.62], ['G5', 1.5, 0.58],
    ['D6', 1.5, 0.64], ['B5', 1.5, 0.58],
    ['C6', 1.5, 0.64], ['A5', 1.5, 0.58],
    ['B5', 1.5, 0.6], ['G5', 1.5, 0.56],
    ['A5', 1.5, 0.64], ['F5', 1.5, 0.58],
    ['G5', 1.5, 0.62], ['E5', 1.5, 0.58],
    ['F5', 1.5, 0.6], ['A5', 1.5, 0.62],
    ['G#5', 1.5, 0.62], ['B5', 1.5, 0.64],
    ['A5', 2.5, 0.66], [null, 0.5],
  ]);

  return {
    id: 'vision',
    name: 'Vision of the Spire',
    zone: "Wizards' Tower",
    unlockHint: "Unlocked at the Wizards' Tower & Causeway south of Draynor",
    scope: 'f2p',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Serene mystical 3/4 waltz of silver harp, airy flute, shimmering celesta, chimes, and cathedral choir.',
    channels: [
      { voice: 'flute', pan: -0.14, gain: 0.86, notes: fluteLead },
      { voice: 'harp', pan: 0.2, gain: 0.86, notes: harpNotes },
      { voice: 'celesta', pan: 0.28, gain: 0.72, notes: celestaEcho },
      { voice: 'choir', pan: 0, gain: 0.68, notes: choirNotes },
      { voice: 'chime', pan: -0.25, gain: 0.54, notes: chimeNotes },
      { voice: 'bass', pan: -0.04, gain: 0.68, notes: bassNotes },
    ],
  };
}

// ===========================================================================
// 21. GARDEN ("Varrock Gardens") — Graceful G-major Renaissance city theme (35.6s)
// ===========================================================================
export function buildGarden(): MusicTrackData {
  const bpm = 108;
  const beatsPerBar = 4;
  const totalBeats = 64;

  const prog: ReadonlyArray<{ chord: readonly string[]; bass: string; bass2: string }> = [
    { chord: ['G3', 'B3', 'D4', 'G4'], bass: 'G2', bass2: 'D2' },
    { chord: ['D4', 'F#4', 'A4', 'D5'], bass: 'D2', bass2: 'A2' },
    { chord: ['E3', 'G3', 'B3', 'E4'], bass: 'E2', bass2: 'B2' },
    { chord: ['B3', 'D4', 'F#4', 'B4'], bass: 'B1', bass2: 'F#2' },
    { chord: ['C4', 'E4', 'G4', 'C5'], bass: 'C2', bass2: 'G2' },
    { chord: ['G3', 'B3', 'D4', 'G4'], bass: 'G2', bass2: 'D2' },
    { chord: ['A3', 'C4', 'E4', 'A4'], bass: 'A2', bass2: 'E2' },
    { chord: ['D4', 'F#4', 'A4', 'D5'], bass: 'D2', bass2: 'A2' },
    // Section B — cheerful Varrock Fountain square promenade
    { chord: ['C4', 'E4', 'G4', 'C5'], bass: 'C2', bass2: 'G2' },
    { chord: ['D4', 'F#4', 'A4', 'D5'], bass: 'D2', bass2: 'A2' },
    { chord: ['G3', 'B3', 'D4', 'G4'], bass: 'G2', bass2: 'B2' },
    { chord: ['E3', 'G3', 'B3', 'E4'], bass: 'E2', bass2: 'B2' },
    { chord: ['C4', 'E4', 'G4', 'C5'], bass: 'C2', bass2: 'G2' },
    { chord: ['A3', 'C4', 'E4', 'A4'], bass: 'A2', bass2: 'E2' },
    { chord: ['D4', 'F#4', 'A4', 'D5'], bass: 'D2', bass2: 'A2' },
    { chord: ['G3', 'B3', 'D4', 'G4'], bass: 'G2', bass2: 'D2' },
  ];

  const luteNotes: NoteEvent[] = [];
  const harpsNotes: NoteEvent[] = [];
  const pizzNotes: NoteEvent[] = [];
  const bassNotes: NoteEvent[] = [];

  prog.forEach((bar, i) => {
    const b = i * 4;
    luteNotes.push(...arpeggio(b, 4, bar.chord, 0.5, [0, 2, 1, 3, 2, 1, 0, 2], 0.68));
    harpsNotes.push(
      { beat: b + 0.0, dur: 0.45, note: bar.chord[2], vel: 0.54 },
      { beat: b + 1.0, dur: 0.45, note: bar.chord[3], vel: 0.5 },
      { beat: b + 2.0, dur: 0.45, note: bar.chord[1], vel: 0.52 },
      { beat: b + 3.0, dur: 0.45, note: bar.chord[3], vel: 0.54 },
    );
    pizzNotes.push(
      { beat: b + 0.0, dur: 0.4, note: bar.chord[0], vel: 0.56 },
      { beat: b + 2.0, dur: 0.4, note: bar.chord[2], vel: 0.52 },
    );
    bassNotes.push(
      { beat: b + 0.0, dur: 1.8, note: bar.bass, vel: 0.72 },
      { beat: b + 2.0, dur: 1.8, note: bar.bass2, vel: 0.64 },
    );
  });

  const fluteLead = melody(0, [
    ['B4', 1.0, 0.84], ['D5', 0.5, 0.82], ['G5', 0.5, 0.88], ['F#5', 1.0, 0.86], ['D5', 1.0, 0.82],
    ['A5', 1.5, 0.88], ['F#5', 0.5, 0.82], ['D5', 2.0, 0.82],
    ['G5', 1.0, 0.86], ['E5', 1.0, 0.82], ['B4', 1.0, 0.78], ['E5', 1.0, 0.82],
    ['D5', 1.5, 0.84], ['B4', 0.5, 0.78], ['F#4', 2.0, 0.78],
    ['E5', 1.0, 0.84], ['G5', 1.0, 0.86], ['C6', 1.0, 0.9], ['B5', 1.0, 0.86],
    ['A5', 1.0, 0.84], ['G5', 1.0, 0.84], ['D5', 2.0, 0.82],
    ['E5', 1.0, 0.84], ['C5', 1.0, 0.8], ['A4', 1.0, 0.78], ['E5', 1.0, 0.82],
    ['F#5', 2.5, 0.86], [null, 1.5],
    // Section B
    ['G5', 1.5, 0.88], ['E5', 0.5, 0.82], ['C5', 1.0, 0.8], ['E5', 1.0, 0.84],
    ['F#5', 1.5, 0.88], ['A5', 0.5, 0.88], ['D5', 2.0, 0.84],
    ['B5', 1.5, 0.92], ['G5', 0.5, 0.86], ['D5', 1.0, 0.82], ['G5', 1.0, 0.86],
    ['E5', 1.5, 0.84], ['B4', 0.5, 0.8], ['G4', 2.0, 0.78],
    ['C5', 1.0, 0.82], ['E5', 1.0, 0.84], ['G5', 1.0, 0.86], ['C6', 1.0, 0.9],
    ['A5', 1.5, 0.88], ['E5', 0.5, 0.82], ['C5', 2.0, 0.82],
    ['D5', 1.0, 0.84], ['F#5', 1.0, 0.86], ['A5', 1.0, 0.88], ['F#5', 1.0, 0.84],
    ['G5', 3.0, 0.9], [null, 1.0],
  ]);

  return {
    id: 'garden',
    name: 'Varrock Gardens',
    zone: 'Varrock Square',
    unlockHint: 'Unlocked in Varrock Central Square, Shops & West/East Banks',
    scope: 'f2p',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Graceful Renaissance G-major lute, crisp harpsichord, pizzicato, and wooden flute for Varrock Square.',
    channels: [
      { voice: 'flute', pan: -0.1, gain: 0.86, notes: fluteLead },
      { voice: 'lute', pan: 0.22, gain: 0.84, notes: luteNotes },
      { voice: 'harpsichord', pan: -0.24, gain: 0.68, notes: harpsNotes },
      { voice: 'pizzicato', pan: 0.14, gain: 0.72, notes: pizzNotes },
      { voice: 'bass', pan: -0.05, gain: 0.78, notes: bassNotes },
    ],
  };
}

// ===========================================================================
// 22. ADVENTURE ("Palace of Varrock") — Uplifting D-major heroic palace theme (33.7s)
// ===========================================================================
export function buildAdventure(): MusicTrackData {
  const bpm = 114;
  const beatsPerBar = 4;
  const totalBeats = 64;

  const chords: ReadonlyArray<{ chord: readonly string[]; pad: readonly string[]; bass: string }> = [
    { chord: ['D4', 'F#4', 'A4', 'D5'], pad: ['D3', 'A3', 'F#4'], bass: 'D2' },
    { chord: ['A3', 'C#4', 'E4', 'A4'], pad: ['A2', 'E3', 'C#4'], bass: 'A1' },
    { chord: ['B3', 'D4', 'F#4', 'B4'], pad: ['B2', 'F#3', 'D4'], bass: 'B1' },
    { chord: ['G3', 'B3', 'D4', 'G4'], pad: ['G2', 'D3', 'B3'], bass: 'G1' },
    { chord: ['D4', 'F#4', 'A4', 'D5'], pad: ['D3', 'A3', 'F#4'], bass: 'D2' },
    { chord: ['G3', 'B3', 'D4', 'G4'], pad: ['G2', 'D3', 'B3'], bass: 'G1' },
    { chord: ['E3', 'G3', 'B3', 'E4'], pad: ['E2', 'B2', 'G3'], bass: 'E2' },
    { chord: ['A3', 'C#4', 'E4', 'A4'], pad: ['A2', 'E3', 'C#4'], bass: 'A1' },
    // Section B — Royal Palace Triumph
    { chord: ['G3', 'B3', 'D4', 'G4'], pad: ['G2', 'D3', 'B3'], bass: 'G1' },
    { chord: ['A3', 'C#4', 'E4', 'A4'], pad: ['A2', 'E3', 'C#4'], bass: 'A1' },
    { chord: ['F#3', 'A3', 'D4', 'F#4'], pad: ['F#2', 'D3', 'A3'], bass: 'F#2' },
    { chord: ['B3', 'D4', 'F#4', 'B4'], pad: ['B2', 'F#3', 'D4'], bass: 'B1' },
    { chord: ['G3', 'B3', 'D4', 'G4'], pad: ['G2', 'D3', 'B3'], bass: 'G1' },
    { chord: ['D4', 'F#4', 'A4', 'D5'], pad: ['D3', 'A3', 'F#4'], bass: 'D2' },
    { chord: ['A3', 'C#4', 'E4', 'A4'], pad: ['A2', 'E3', 'C#4'], bass: 'A1' },
    { chord: ['D4', 'F#4', 'A4', 'D5'], pad: ['D3', 'A3', 'F#4'], bass: 'D2' },
  ];

  const harpNotes: NoteEvent[] = [];
  const stringNotes: NoteEvent[] = [];
  const bassNotes: NoteEvent[] = [];
  const hits: PercussionEvent[] = [];

  chords.forEach((bar, i) => {
    const b = i * 4;
    harpNotes.push(...arpeggio(b, 4, bar.chord, 0.5, [0, 1, 2, 3, 2, 1, 0, 2], 0.62));
    stringNotes.push(...padChord(b, 4, bar.pad, 0.52));
    bassNotes.push(
      { beat: b + 0.0, dur: 1.5, note: bar.bass, vel: 0.84 },
      { beat: b + 1.5, dur: 0.45, note: bar.bass, vel: 0.66 },
      { beat: b + 2.0, dur: 1.8, note: bar.bass, vel: 0.78 },
    );
    hits.push(
      { beat: b + 0.0, kind: 'timpani', note: bar.bass, vel: 0.64 },
      { beat: b + 1.0, kind: 'snare', vel: 0.36 },
      { beat: b + 2.0, kind: 'frame_low', vel: 0.52 },
      { beat: b + 3.0, kind: 'snare', vel: 0.42 },
    );
    if (i === 7 || i === 15) {
      hits.push(
        { beat: b + 3.25, kind: 'snare', vel: 0.48 },
        { beat: b + 3.5, kind: 'snare', vel: 0.56 },
        { beat: b + 3.75, kind: 'snare', vel: 0.64 },
      );
    }
  });

  const brassLead = melody(0, [
    ['A4', 1.0, 0.86], ['D5', 1.5, 0.92], ['F#5', 0.5, 0.88], ['A5', 1.0, 0.94],
    ['G5', 1.0, 0.88], ['E5', 1.0, 0.86], ['C#5', 2.0, 0.84],
    ['D5', 1.5, 0.9], ['B4', 0.5, 0.84], ['F#4', 1.0, 0.82], ['B4', 1.0, 0.86],
    ['G4', 1.0, 0.84], ['B4', 1.0, 0.86], ['D5', 2.0, 0.88],
    ['F#5', 1.5, 0.92], ['D5', 0.5, 0.86], ['A4', 1.0, 0.84], ['D5', 1.0, 0.88],
    ['G5', 1.5, 0.92], ['B5', 0.5, 0.92], ['G5', 2.0, 0.88],
    ['E5', 1.0, 0.86], ['G5', 1.0, 0.88], ['F#5', 1.0, 0.86], ['E5', 1.0, 0.84],
    ['E5', 2.5, 0.88], [null, 1.5],
    // Section B
    ['B5', 1.5, 0.94], ['G5', 0.5, 0.88], ['D5', 1.0, 0.86], ['G5', 1.0, 0.88],
    ['A5', 1.5, 0.94], ['E5', 0.5, 0.88], ['C#5', 2.0, 0.86],
    ['A5', 1.5, 0.94], ['F#5', 0.5, 0.88], ['D5', 2.0, 0.88],
    ['F#5', 1.0, 0.88], ['D5', 1.0, 0.86], ['B4', 2.0, 0.84],
    ['G5', 1.0, 0.88], ['B5', 1.0, 0.92], ['A5', 1.0, 0.9], ['G5', 1.0, 0.88],
    ['F#5', 1.5, 0.9], ['D5', 0.5, 0.86], ['A4', 2.0, 0.84],
    ['E5', 1.0, 0.88], ['G5', 1.0, 0.9], ['F#5', 1.0, 0.9], ['E5', 1.0, 0.88],
    ['D5', 3.0, 0.94], [null, 1.0],
  ]);

  return {
    id: 'adventure',
    name: 'Palace of Varrock',
    zone: "Varrock Palace / Champions' Guild",
    unlockHint: "Unlocked at Varrock Palace, Museum & Champions' Guild",
    scope: 'f2p',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Uplifting heroic D-major French horn fanfare, soaring strings, harp arpeggios, and Renaissance snare.',
    channels: [
      { voice: 'brass', pan: 0.08, gain: 0.86, notes: brassLead },
      { voice: 'strings', pan: 0, gain: 0.78, notes: stringNotes },
      { voice: 'harp', pan: -0.22, gain: 0.74, notes: harpNotes },
      { voice: 'bass', pan: -0.05, gain: 0.84, notes: bassNotes },
    ],
    percussion: { pan: 0.1, gain: 0.72, hits },
  };
}

// ===========================================================================
// 23. FOREVER ("Edgeville Twilight") — Poignant E-minor / G-major Edgeville theme (36.5s)
// ===========================================================================
export function buildForever(): MusicTrackData {
  const bpm = 92;
  const beatsPerBar = 4;
  const totalBeats = 56; // 14 bars

  const bars: ReadonlyArray<{ chord: readonly string[]; pad: readonly string[]; bass: string }> = [
    { chord: ['E3', 'B3', 'E4', 'G4'], pad: ['E3', 'G3', 'B3'], bass: 'E2' },
    { chord: ['C3', 'G3', 'C4', 'E4'], pad: ['C3', 'E3', 'G3'], bass: 'C2' },
    { chord: ['G3', 'D4', 'G4', 'B4'], pad: ['G3', 'B3', 'D4'], bass: 'G2' },
    { chord: ['D3', 'A3', 'D4', 'F#4'], pad: ['D3', 'F#3', 'A3'], bass: 'D2' },
    { chord: ['E3', 'B3', 'E4', 'G4'], pad: ['E3', 'G3', 'B3'], bass: 'E2' },
    { chord: ['A3', 'E4', 'A4', 'C5'], pad: ['A3', 'C4', 'E4'], bass: 'A2' },
    { chord: ['B3', 'F#4', 'B4', 'D#5'], pad: ['B3', 'D#4', 'F#4'], bass: 'B1' },
    // Section B — warm twilight glow over Edgeville Monastery
    { chord: ['G3', 'D4', 'G4', 'B4'], pad: ['G3', 'B3', 'D4'], bass: 'G2' },
    { chord: ['D3', 'A3', 'D4', 'F#4'], pad: ['D3', 'F#3', 'A3'], bass: 'D2' },
    { chord: ['E3', 'B3', 'E4', 'G4'], pad: ['E3', 'G3', 'B3'], bass: 'E2' },
    { chord: ['C3', 'G3', 'C4', 'E4'], pad: ['C3', 'E3', 'G3'], bass: 'C2' },
    { chord: ['A3', 'E4', 'A4', 'C5'], pad: ['A3', 'C4', 'E4'], bass: 'A2' },
    { chord: ['B3', 'F#4', 'B4', 'D#5'], pad: ['B3', 'D#4', 'F#4'], bass: 'B1' },
    { chord: ['E3', 'B3', 'E4', 'G4'], pad: ['E3', 'G3', 'B3'], bass: 'E2' },
  ];

  const harpNotes: NoteEvent[] = [];
  const stringNotes: NoteEvent[] = [];
  const bassNotes: NoteEvent[] = [];

  bars.forEach((bar, i) => {
    const b = i * 4;
    harpNotes.push(...arpeggio(b, 4, bar.chord, 0.5, [0, 1, 2, 3, 2, 1, 2, 3], 0.64));
    stringNotes.push(...padChord(b, 4, bar.pad, 0.52));
    bassNotes.push({ beat: b, dur: 3.85, note: bar.bass, vel: 0.7 });
  });

  const fluteLead = melody(0, [
    ['B4', 1.5, 0.82], ['E5', 0.5, 0.84], ['G5', 1.5, 0.88], ['F#5', 0.5, 0.82],
    ['E5', 2.0, 0.84], ['C5', 1.5, 0.78], [null, 0.5],
    ['D5', 1.5, 0.84], ['G5', 0.5, 0.86], ['B5', 1.5, 0.88], ['A5', 0.5, 0.84],
    ['F#5', 2.5, 0.84], [null, 1.5],
    ['G5', 1.5, 0.86], ['E5', 0.5, 0.82], ['B4', 1.0, 0.78], ['E5', 1.0, 0.82],
    ['C5', 1.5, 0.82], ['A4', 0.5, 0.78], ['E5', 2.0, 0.84],
    ['D#5', 2.0, 0.84], ['F#5', 1.5, 0.86], [null, 0.5],
    // Section B
    ['G5', 1.5, 0.88], ['B5', 0.5, 0.9], ['A5', 1.0, 0.86], ['G5', 1.0, 0.84],
    ['F#5', 1.5, 0.86], ['D5', 0.5, 0.8], ['A4', 2.0, 0.78],
    ['B4', 1.0, 0.82], ['E5', 1.0, 0.84], ['G5', 1.5, 0.88], ['F#5', 0.5, 0.82],
    ['E5', 2.5, 0.86], [null, 1.5],
    ['C5', 1.0, 0.82], ['E5', 1.0, 0.84], ['A5', 1.5, 0.88], ['G5', 0.5, 0.84],
    ['F#5', 1.5, 0.86], ['D#5', 0.5, 0.82], ['B4', 2.0, 0.8],
    ['E5', 3.0, 0.88], [null, 1.0],
  ]);

  const oboeResp = melody(28, [
    [null, 2.0], ['D5', 1.0, 0.64], ['B4', 1.0, 0.6],
    [null, 2.0], ['F#4', 2.0, 0.6],
    [null, 2.0], ['E5', 1.0, 0.66], ['B4', 1.0, 0.62],
    ['G4', 2.0, 0.62], ['C5', 2.0, 0.66],
    ['E5', 2.0, 0.68], ['C5', 2.0, 0.64],
    ['B4', 2.0, 0.66], ['F#4', 2.0, 0.62],
    ['G4', 3.0, 0.68], [null, 1.0],
  ]);

  return {
    id: 'forever',
    name: 'Edgeville Twilight',
    zone: 'Edgeville / Monastery',
    unlockHint: 'Unlocked in Edgeville Town, Bank & Edgeville Monastery',
    scope: 'f2p',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Poignant nostalgic E-minor solo flute, gentle harp arpeggios, warm strings, and wistful oboe.',
    channels: [
      { voice: 'flute', pan: -0.14, gain: 0.86, notes: fluteLead },
      { voice: 'woodwind', pan: 0.22, gain: 0.68, notes: oboeResp },
      { voice: 'harp', pan: 0.18, gain: 0.82, notes: harpNotes },
      { voice: 'strings', pan: 0, gain: 0.78, notes: stringNotes },
      { voice: 'bass', pan: -0.05, gain: 0.72, notes: bassNotes },
    ],
  };
}

// ===========================================================================
// 24. LONG WAY HOME — Rustic D-major Rimmington / Crafting Guild bagpipe & fiddle (36.2s)
// ===========================================================================
export function buildLongWayHome(): MusicTrackData {
  const bpm = 106;
  const beatsPerBar = 4;
  const totalBeats = 64;

  const chords: ReadonlyArray<{ chord: readonly string[]; bass: string; fifth: string }> = [
    { chord: ['D4', 'F#4', 'A4', 'D5'], bass: 'D2', fifth: 'A2' },
    { chord: ['G3', 'B3', 'D4', 'G4'], bass: 'G2', fifth: 'D2' },
    { chord: ['D4', 'F#4', 'A4', 'D5'], bass: 'D2', fifth: 'A2' },
    { chord: ['A3', 'C#4', 'E4', 'A4'], bass: 'A2', fifth: 'E2' },
    { chord: ['B3', 'D4', 'F#4', 'B4'], bass: 'B1', fifth: 'F#2' },
    { chord: ['G3', 'B3', 'D4', 'G4'], bass: 'G2', fifth: 'D2' },
    { chord: ['A3', 'C#4', 'E4', 'A4'], bass: 'A2', fifth: 'E2' },
    { chord: ['D4', 'F#4', 'A4', 'D5'], bass: 'D2', fifth: 'A2' },
    // Section B — sunny seaside road to Rimmington
    { chord: ['G3', 'B3', 'D4', 'G4'], bass: 'G2', fifth: 'D2' },
    { chord: ['D4', 'F#4', 'A4', 'D5'], bass: 'D2', fifth: 'A2' },
    { chord: ['A3', 'C#4', 'E4', 'A4'], bass: 'A2', fifth: 'E2' },
    { chord: ['B3', 'D4', 'F#4', 'B4'], bass: 'B1', fifth: 'F#2' },
    { chord: ['G3', 'B3', 'D4', 'G4'], bass: 'G2', fifth: 'D2' },
    { chord: ['D4', 'F#4', 'A4', 'D5'], bass: 'D2', fifth: 'A2' },
    { chord: ['A3', 'C#4', 'E4', 'A4'], bass: 'A2', fifth: 'E2' },
    { chord: ['D4', 'F#4', 'A4', 'D5'], bass: 'D2', fifth: 'A2' },
  ];

  const luteNotes: NoteEvent[] = [];
  const bassNotes: NoteEvent[] = [];
  const hits: PercussionEvent[] = [];

  chords.forEach((bar, i) => {
    const b = i * 4;
    luteNotes.push(...arpeggio(b, 4, bar.chord, 0.5, [0, 1, 2, 1, 3, 2, 1, 2], 0.68));
    bassNotes.push(
      { beat: b + 0.0, dur: 1.75, note: bar.bass, vel: 0.78 },
      { beat: b + 2.0, dur: 1.75, note: bar.fifth, vel: 0.7 },
    );
    hits.push(
      { beat: b + 0.0, kind: 'frame_low', vel: 0.62 },
      { beat: b + 1.0, kind: 'shaker', vel: 0.42 },
      { beat: b + 2.0, kind: 'frame_high', vel: 0.54 },
      { beat: b + 3.0, kind: 'shaker', vel: 0.46 },
    );
  });

  const bagpipeLead = melody(0, [
    ['D5', 1.0, 0.8], ['F#5', 0.5, 0.82], ['A5', 0.5, 0.86], ['F#5', 1.0, 0.82], ['E5', 1.0, 0.8],
    ['D5', 1.5, 0.82], ['B4', 0.5, 0.78], ['G4', 2.0, 0.78],
    ['A4', 1.0, 0.8], ['D5', 1.0, 0.84], ['F#5', 1.0, 0.86], ['D5', 1.0, 0.82],
    ['E5', 2.5, 0.84], [null, 1.5],
    ['F#5', 1.5, 0.86], ['D5', 0.5, 0.82], ['B4', 1.0, 0.8], ['D5', 1.0, 0.82],
    ['B4', 1.0, 0.8], ['G4', 1.0, 0.78], ['B4', 1.0, 0.82], ['D5', 1.0, 0.84],
    ['E5', 1.5, 0.84], ['C#5', 0.5, 0.8], ['A4', 2.0, 0.8],
    ['D5', 3.0, 0.86], [null, 1.0],
    // Section B — rest while fiddle sings, return for grand finale
    [null, 16.0],
    ['G5', 1.5, 0.86], ['B5', 0.5, 0.88], ['G5', 1.0, 0.84], ['D5', 1.0, 0.82],
    ['F#5', 1.5, 0.86], ['A5', 0.5, 0.88], ['D5', 2.0, 0.84],
    ['E5', 1.0, 0.84], ['G5', 1.0, 0.86], ['F#5', 1.0, 0.86], ['E5', 1.0, 0.84],
    ['D5', 3.0, 0.88], [null, 1.0],
  ]);

  const fiddleLead = melody(32, [
    ['B4', 0.5, 0.82], ['D5', 0.5, 0.84], ['G5', 1.0, 0.88], ['B5', 1.0, 0.9], ['G5', 1.0, 0.86],
    ['A5', 1.5, 0.9], ['F#5', 0.5, 0.84], ['D5', 2.0, 0.84],
    ['E5', 1.0, 0.86], ['G5', 0.5, 0.88], ['F#5', 0.5, 0.86], ['E5', 1.0, 0.84], ['C#5', 1.0, 0.82],
    ['D5', 1.5, 0.86], ['F#5', 0.5, 0.86], ['B4', 2.0, 0.82],
    ['G5', 1.0, 0.88], ['E5', 1.0, 0.84], ['D5', 1.0, 0.84], ['B4', 1.0, 0.82],
    ['A4', 1.0, 0.82], ['D5', 1.0, 0.86], ['F#5', 1.5, 0.88], ['D5', 0.5, 0.84],
    ['E5', 1.0, 0.86], ['C#5', 1.0, 0.84], ['A4', 1.0, 0.82], ['E5', 1.0, 0.86],
    ['D5', 3.0, 0.9], [null, 1.0],
  ]);

  return {
    id: 'long_way_home',
    name: 'Long Way Home',
    zone: 'Rimmington / Crafting Guild',
    unlockHint: 'Unlocked in Rimmington, Crafting Guild & Falador South Farms',
    scope: 'f2p',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Rustic wandering D-major highland bagpipe chanter, sprightly folk fiddle, acoustic lute, and frame drum.',
    channels: [
      { voice: 'bagpipe', pan: -0.14, gain: 0.82, notes: bagpipeLead },
      { voice: 'fiddle', pan: 0.16, gain: 0.84, notes: fiddleLead },
      { voice: 'lute', pan: 0.24, gain: 0.82, notes: luteNotes },
      { voice: 'bass', pan: -0.05, gain: 0.78, notes: bassNotes },
    ],
    percussion: { pan: 0, gain: 0.74, hits },
  };
}

// ===========================================================================
// 25. JUNGLE ISLAND ("Karamja Shores") — Vibrant F-major tropical marimba & flute (33.1s)
// ===========================================================================
export function buildJungleIsland(): MusicTrackData {
  const bpm = 116;
  const beatsPerBar = 4;
  const totalBeats = 64;

  const chords: ReadonlyArray<{ chord: readonly string[]; bass: string; bass2: string }> = [
    { chord: ['F4', 'A4', 'C5', 'F5'], bass: 'F2', bass2: 'C2' },
    { chord: ['Bb3', 'D4', 'F4', 'Bb4'], bass: 'Bb1', bass2: 'F2' },
    { chord: ['C4', 'E4', 'G4', 'C5'], bass: 'C2', bass2: 'G2' },
    { chord: ['F4', 'A4', 'C5', 'F5'], bass: 'F2', bass2: 'C2' },
    { chord: ['D4', 'F4', 'A4', 'D5'], bass: 'D2', bass2: 'A2' },
    { chord: ['Bb3', 'D4', 'F4', 'Bb4'], bass: 'Bb1', bass2: 'F2' },
    { chord: ['G3', 'Bb3', 'D4', 'G4'], bass: 'G2', bass2: 'D2' },
    { chord: ['C4', 'E4', 'G4', 'C5'], bass: 'C2', bass2: 'G2' },
    // Section B — Musa Point Banana Plantation groove
    { chord: ['Bb3', 'D4', 'F4', 'Bb4'], bass: 'Bb1', bass2: 'F2' },
    { chord: ['C4', 'E4', 'G4', 'C5'], bass: 'C2', bass2: 'G2' },
    { chord: ['A3', 'C4', 'F4', 'A4'], bass: 'A2', bass2: 'C2' },
    { chord: ['D4', 'F4', 'A4', 'D5'], bass: 'D2', bass2: 'A2' },
    { chord: ['Bb3', 'D4', 'F4', 'Bb4'], bass: 'Bb1', bass2: 'F2' },
    { chord: ['F4', 'A4', 'C5', 'F5'], bass: 'F2', bass2: 'C2' },
    { chord: ['C4', 'E4', 'G4', 'C5'], bass: 'C2', bass2: 'G2' },
    { chord: ['F4', 'A4', 'C5', 'F5'], bass: 'F2', bass2: 'C2' },
  ];

  const marimbaBed: NoteEvent[] = [];
  const harpNotes: NoteEvent[] = [];
  const bassNotes: NoteEvent[] = [];
  const hits: PercussionEvent[] = [];

  chords.forEach((bar, i) => {
    const b = i * 4;
    // Syncopated island calypso marimba groove!
    marimbaBed.push(
      { beat: b + 0.0, dur: 0.45, note: bar.chord[0], vel: 0.78 },
      { beat: b + 0.5, dur: 0.45, note: bar.chord[2], vel: 0.66 },
      { beat: b + 1.5, dur: 0.45, note: bar.chord[1], vel: 0.74 },
      { beat: b + 2.0, dur: 0.45, note: bar.chord[3], vel: 0.76 },
      { beat: b + 2.5, dur: 0.45, note: bar.chord[2], vel: 0.64 },
      { beat: b + 3.0, dur: 0.45, note: bar.chord[1], vel: 0.72 },
      { beat: b + 3.5, dur: 0.45, note: bar.chord[2], vel: 0.68 },
    );
    harpNotes.push(...arpeggio(b, 4, bar.chord, 1.0, [0, 2, 1, 3], 0.58));
    bassNotes.push(
      { beat: b + 0.0, dur: 1.4, note: bar.bass, vel: 0.82 },
      { beat: b + 1.5, dur: 0.45, note: bar.bass2, vel: 0.7 },
      { beat: b + 2.5, dur: 1.3, note: bar.bass2, vel: 0.76 },
    );
    // Tropical hand-drum & shaker island groove
    hits.push(
      { beat: b + 0.0, kind: 'darbuka_doum', vel: 0.78 },
      { beat: b + 0.5, kind: 'shaker', vel: 0.48 },
      { beat: b + 1.0, kind: 'darbuka_tek', vel: 0.58 },
      { beat: b + 1.5, kind: 'darbuka_doum', vel: 0.62 },
      { beat: b + 2.0, kind: 'rim', vel: 0.6 },
      { beat: b + 2.5, kind: 'shaker', vel: 0.52 },
      { beat: b + 3.0, kind: 'darbuka_tek', vel: 0.64 },
      { beat: b + 3.5, kind: 'shaker', vel: 0.48 },
    );
  });

  const fluteLead = melody(0, [
    ['C5', 0.5, 0.84], ['F5', 1.0, 0.88], ['A5', 0.5, 0.88], ['G5', 1.0, 0.84], ['F5', 1.0, 0.84],
    ['D5', 1.5, 0.84], ['F5', 0.5, 0.84], ['Bb5', 2.0, 0.9],
    ['A5', 1.0, 0.88], ['G5', 0.5, 0.84], ['E5', 0.5, 0.82], ['C5', 1.0, 0.8], ['G5', 1.0, 0.86],
    ['F5', 2.5, 0.88], [null, 1.5],
    ['A5', 1.0, 0.88], ['F5', 0.5, 0.84], ['D5', 0.5, 0.82], ['F5', 1.0, 0.84], ['A5', 1.0, 0.88],
    ['Bb5', 1.5, 0.9], ['G5', 0.5, 0.84], ['D5', 2.0, 0.82],
    ['G5', 1.0, 0.86], ['Bb5', 1.0, 0.88], ['A5', 1.0, 0.86], ['G5', 1.0, 0.84],
    ['G5', 2.5, 0.86], [null, 1.5],
    // Section B
    ['D6', 1.5, 0.92], ['Bb5', 0.5, 0.86], ['F5', 1.0, 0.84], ['Bb5', 1.0, 0.88],
    ['C6', 1.5, 0.92], ['G5', 0.5, 0.86], ['E5', 2.0, 0.84],
    ['A5', 1.0, 0.88], ['C6', 1.0, 0.92], ['A5', 1.0, 0.88], ['F5', 1.0, 0.84],
    ['D5', 1.5, 0.84], ['F5', 0.5, 0.84], ['A5', 2.0, 0.88],
    ['Bb5', 1.0, 0.9], ['G5', 1.0, 0.86], ['F5', 1.0, 0.84], ['D5', 1.0, 0.82],
    ['C5', 1.0, 0.84], ['F5', 1.0, 0.88], ['A5', 2.0, 0.9],
    ['G5', 1.0, 0.88], ['E5', 1.0, 0.84], ['G5', 1.0, 0.88], ['C6', 1.0, 0.92],
    ['F5', 3.0, 0.92], [null, 1.0],
  ]);

  return {
    id: 'jungle_island',
    name: 'Karamja Shores',
    zone: 'Karamja Island / Musa Point',
    unlockHint: 'Unlocked on Karamja Island, Musa Point & Banana Plantation',
    scope: 'f2p',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Vibrant tropical F-major rosewood marimba, island bamboo flute, harp, and syncopated hand drums.',
    channels: [
      { voice: 'marimba', pan: 0.2, gain: 0.92, notes: marimbaBed },
      { voice: 'flute', pan: -0.14, gain: 0.86, notes: fluteLead },
      { voice: 'harp', pan: -0.24, gain: 0.66, notes: harpNotes },
      { voice: 'bass', pan: -0.04, gain: 0.82, notes: bassNotes },
    ],
    percussion: { pan: 0.08, gain: 0.82, hits },
  };
}

// ===========================================================================
// 26. SCAPE CAVE ("Depths Below") — D Dorian echoing cavern & dungeon theme (34.3s)
// ===========================================================================
export function buildScapeCave(): MusicTrackData {
  const bpm = 84;
  const beatsPerBar = 4;
  const totalBeats = 48; // 12 bars

  const bars: ReadonlyArray<{ pad: readonly string[]; pizz: readonly string[]; bass: string }> = [
    { pad: ['D3', 'A3', 'F4'], pizz: ['D4', 'F4', 'A4'], bass: 'D2' },
    { pad: ['C3', 'G3', 'E4'], pizz: ['C4', 'E4', 'G4'], bass: 'C2' },
    { pad: ['Bb2', 'F3', 'D4'], pizz: ['Bb3', 'D4', 'F4'], bass: 'Bb1' },
    { pad: ['A2', 'E3', 'C#4'], pizz: ['A3', 'C#4', 'E4'], bass: 'A1' },
    { pad: ['D3', 'A3', 'F4'], pizz: ['D4', 'F4', 'A4'], bass: 'D2' },
    { pad: ['G2', 'D3', 'B3'], pizz: ['G3', 'B3', 'D4'], bass: 'G1' },
    { pad: ['F2', 'C3', 'A3'], pizz: ['F3', 'A3', 'C4'], bass: 'F1' },
    { pad: ['A2', 'E3', 'C#4'], pizz: ['A3', 'C#4', 'E4'], bass: 'A1' },
    { pad: ['G2', 'D3', 'Bb3'], pizz: ['G3', 'Bb3', 'D4'], bass: 'G1' },
    { pad: ['D3', 'A3', 'F4'], pizz: ['D4', 'F4', 'A4'], bass: 'D2' },
    { pad: ['E2', 'B2', 'G3'], pizz: ['E3', 'G3', 'B3'], bass: 'E2' },
    { pad: ['A2', 'E3', 'C#4'], pizz: ['A3', 'C#4', 'E4'], bass: 'A1' },
  ];

  const stringNotes: NoteEvent[] = [];
  const pizzNotes: NoteEvent[] = [];
  const chimeNotes: NoteEvent[] = [];
  const bassNotes: NoteEvent[] = [];
  const hits: PercussionEvent[] = [];

  bars.forEach((bar, i) => {
    const b = i * 4;
    stringNotes.push(...padChord(b, 4, bar.pad, 0.44));
    pizzNotes.push(
      { beat: b + 0.0, dur: 0.4, note: bar.pizz[0], vel: 0.58 },
      { beat: b + 1.0, dur: 0.35, note: bar.pizz[1], vel: 0.48 },
      { beat: b + 2.0, dur: 0.4, note: bar.pizz[2], vel: 0.56 },
      { beat: b + 3.5, dur: 0.35, note: bar.pizz[1], vel: 0.44 },
    );
    bassNotes.push({ beat: b, dur: 3.8, note: bar.bass, vel: 0.78 });
    chimeNotes.push({ beat: b + 1.5, dur: 2.0, note: bar.pizz[2], vel: 0.42 });
    if (i % 2 === 0) {
      hits.push({ beat: b + 0.0, kind: 'timpani', note: bar.bass, vel: 0.54 });
    }
    if (i % 4 === 3) {
      hits.push({ beat: b + 3.0, kind: 'timpani', note: 'A1', vel: 0.62 });
    }
  });

  const oboeLead = melody(0, [
    ['A4', 1.5, 0.76], ['F4', 0.5, 0.72], ['D4', 2.0, 0.72],
    ['E4', 1.5, 0.74], ['G4', 0.5, 0.76], ['C5', 2.0, 0.78],
    ['Bb4', 1.5, 0.78], ['A4', 0.5, 0.74], ['F4', 2.0, 0.74],
    ['E4', 2.5, 0.76], [null, 1.5],
    ['D5', 1.5, 0.82], ['A4', 0.5, 0.76], ['F4', 1.0, 0.74], ['A4', 1.0, 0.76],
    ['B4', 1.5, 0.8], ['G4', 0.5, 0.74], ['D4', 2.0, 0.74],
    ['C5', 1.5, 0.8], ['A4', 0.5, 0.76], ['F4', 2.0, 0.76],
    ['E4', 2.0, 0.78], ['A4', 1.5, 0.78], [null, 0.5],
    ['Bb4', 1.5, 0.82], ['G4', 0.5, 0.76], ['D5', 2.0, 0.82],
    ['A4', 1.5, 0.78], ['F4', 0.5, 0.74], ['D4', 2.0, 0.74],
    ['G4', 1.5, 0.76], ['B4', 0.5, 0.78], ['E4', 2.0, 0.76],
    ['A4', 2.5, 0.8], [null, 1.5],
  ]);

  return {
    id: 'scape_cave',
    name: 'Depths Below',
    zone: 'Caverns & Sewers',
    unlockHint: 'Unlocked in Tutorial Cavern, Varrock Sewers, Edgeville Dungeon & Melzar\'s Maze',
    scope: 'f2p',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Mysterious echoing D-Dorian subterranean chimes, hollow woodwind, pizzicato, and distant timpani.',
    channels: [
      { voice: 'woodwind', pan: -0.16, gain: 0.8, notes: oboeLead },
      { voice: 'chime', pan: 0.24, gain: 0.62, notes: chimeNotes },
      { voice: 'pizzicato', pan: -0.22, gain: 0.72, notes: pizzNotes },
      { voice: 'strings', pan: 0, gain: 0.68, notes: stringNotes },
      { voice: 'bass', pan: -0.05, gain: 0.82, notes: bassNotes },
    ],
    percussion: { pan: 0, gain: 0.64, hits },
  };
}

// ===========================================================================
// 27. DUEL ARENA ("Sands of Glory") — Energetic E Phrygian-Dominant desert arena (35.4s)
// ===========================================================================
export function buildDuelArena(): MusicTrackData {
  const bpm = 122;
  const beatsPerBar = 4;
  const totalBeats = 72; // 18 bars

  const bars: ReadonlyArray<{ chord: readonly string[]; bass: string }> = [
    { chord: ['E3', 'G#3', 'B3', 'E4'], bass: 'E2' },
    { chord: ['F3', 'A3', 'C4', 'F4'], bass: 'F2' },
    { chord: ['E3', 'G#3', 'B3', 'E4'], bass: 'E2' },
    { chord: ['D3', 'F3', 'A3', 'D4'], bass: 'D2' },
    { chord: ['E3', 'G#3', 'B3', 'E4'], bass: 'E2' },
    { chord: ['F3', 'A3', 'C4', 'F4'], bass: 'F2' },
    { chord: ['G3', 'B3', 'D4', 'G4'], bass: 'G2' },
    { chord: ['E3', 'G#3', 'B3', 'E4'], bass: 'E2' },
    { chord: ['A3', 'C4', 'E4', 'A4'], bass: 'A2' },
    // Section B — Arena Champions Clash
    { chord: ['A3', 'C4', 'E4', 'A4'], bass: 'A2' },
    { chord: ['G3', 'B3', 'D4', 'G4'], bass: 'G2' },
    { chord: ['F3', 'A3', 'C4', 'F4'], bass: 'F2' },
    { chord: ['E3', 'G#3', 'B3', 'E4'], bass: 'E2' },
    { chord: ['F3', 'A3', 'C4', 'F4'], bass: 'F2' },
    { chord: ['G3', 'B3', 'D4', 'G4'], bass: 'G2' },
    { chord: ['D3', 'F3', 'A3', 'D4'], bass: 'D2' },
    { chord: ['F3', 'A3', 'C4', 'F4'], bass: 'F2' },
    { chord: ['E3', 'G#3', 'B3', 'E4'], bass: 'E2' },
  ];

  const oudBed: NoteEvent[] = [];
  const bassNotes: NoteEvent[] = [];
  const hits: PercussionEvent[] = [];

  bars.forEach((bar, i) => {
    const b = i * 4;
    oudBed.push(...arpeggio(b, 4, bar.chord, 0.5, [0, 3, 2, 1, 0, 2, 3, 2], 0.72));
    bassNotes.push(
      { beat: b + 0.0, dur: 1.4, note: bar.bass, vel: 0.88 },
      { beat: b + 1.5, dur: 0.45, note: bar.bass, vel: 0.74 },
      { beat: b + 2.0, dur: 1.4, note: bar.bass, vel: 0.84 },
      { beat: b + 3.5, dur: 0.45, note: bar.bass, vel: 0.76 },
    );
    // Driving Arabic Saidi/Maqsum arena percussion
    hits.push(
      { beat: b + 0.0, kind: 'darbuka_doum', vel: 0.9 },
      { beat: b + 0.5, kind: 'darbuka_tek', vel: 0.64 },
      { beat: b + 1.0, kind: 'tambourine', vel: 0.56 },
      { beat: b + 1.5, kind: 'darbuka_doum', vel: 0.82 },
      { beat: b + 2.0, kind: 'darbuka_doum', vel: 0.84 },
      { beat: b + 2.5, kind: 'darbuka_tek', vel: 0.68 },
      { beat: b + 3.0, kind: 'tambourine', vel: 0.66 },
      { beat: b + 3.5, kind: 'darbuka_tek', vel: 0.72 },
    );
  });

  const brassLead = melody(0, [
    ['E4', 1.0, 0.88], ['G#4', 0.5, 0.88], ['B4', 0.5, 0.92], ['E5', 1.0, 0.94], ['B4', 1.0, 0.88],
    ['C5', 1.5, 0.92], ['A4', 0.5, 0.86], ['F4', 2.0, 0.86],
    ['G#4', 1.0, 0.88], ['B4', 1.0, 0.9], ['E5', 1.0, 0.92], ['D5', 1.0, 0.88],
    ['D5', 1.5, 0.9], ['A4', 0.5, 0.84], ['F4', 2.0, 0.84],
    ['E4', 1.0, 0.88], ['B4', 1.0, 0.92], ['G#4', 1.0, 0.88], ['E4', 1.0, 0.86],
    ['F4', 1.0, 0.88], ['A4', 1.0, 0.9], ['C5', 2.0, 0.92],
    ['B4', 1.0, 0.9], ['D5', 1.0, 0.92], ['G5', 1.5, 0.96], ['D5', 0.5, 0.88],
    ['E5', 2.5, 0.94], [null, 1.5],
    ['C5', 1.0, 0.9], ['A4', 1.0, 0.88], ['E5', 2.0, 0.92],
    // Section B
    ['A5', 1.5, 0.94], ['E5', 0.5, 0.88], ['C5', 1.0, 0.86], ['E5', 1.0, 0.9],
    ['G5', 1.5, 0.94], ['D5', 0.5, 0.88], ['B4', 2.0, 0.86],
    ['F5', 1.5, 0.94], ['C5', 0.5, 0.88], ['A4', 2.0, 0.86],
    ['G#4', 1.0, 0.88], ['B4', 1.0, 0.9], ['E5', 2.0, 0.94],
    ['F5', 1.0, 0.92], ['C5', 1.0, 0.88], ['A4', 1.0, 0.86], ['C5', 1.0, 0.9],
    ['D5', 1.5, 0.92], ['G5', 0.5, 0.94], ['B4', 2.0, 0.88],
    ['D5', 1.0, 0.9], ['A4', 1.0, 0.88], ['F4', 1.0, 0.86], ['A4', 1.0, 0.88],
    ['C5', 1.5, 0.92], ['A4', 0.5, 0.88], ['F4', 2.0, 0.88],
    ['E5', 3.0, 0.96], [null, 1.0],
  ]);

  return {
    id: 'duel_arena',
    name: 'Sands of Glory',
    zone: 'Duel Arena',
    unlockHint: 'Unlocked at the Al Kharid Duel Arena & Grandstands',
    scope: 'f2p',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'High-energy E Phrygian-Dominant desert brass fanfare, brisk oud ostinato, and driving darbuka & tambourine.',
    channels: [
      { voice: 'brass', pan: 0.08, gain: 0.88, notes: brassLead },
      { voice: 'oud', pan: -0.2, gain: 0.88, notes: oudBed },
      { voice: 'bass', pan: -0.05, gain: 0.88, notes: bassNotes },
    ],
    percussion: { pan: 0.05, gain: 0.88, hits },
  };
}

// ===========================================================================
// 28. STRONGHOLD ("Vaults of Security") — G Harmonic Minor gothic dungeon battle (34.3s)
// ===========================================================================
export function buildStronghold(): MusicTrackData {
  const bpm = 112;
  const beatsPerBar = 4;
  const totalBeats = 64;

  const bars: ReadonlyArray<{ chord: readonly string[]; organ: readonly string[]; bass: string }> = [
    { chord: ['G3', 'Bb3', 'D4', 'G4'], organ: ['G2', 'D3', 'Bb3'], bass: 'G1' },
    { chord: ['Eb3', 'G3', 'Bb3', 'Eb4'], organ: ['Eb2', 'Bb2', 'G3'], bass: 'Eb2' },
    { chord: ['C3', 'Eb3', 'G3', 'C4'], organ: ['C2', 'G2', 'Eb3'], bass: 'C2' },
    { chord: ['D3', 'F#3', 'A3', 'D4'], organ: ['D2', 'A2', 'F#3'], bass: 'D2' },
    { chord: ['G3', 'Bb3', 'D4', 'G4'], organ: ['G2', 'D3', 'Bb3'], bass: 'G1' },
    { chord: ['F3', 'A3', 'C4', 'F4'], organ: ['F2', 'C3', 'A3'], bass: 'F1' },
    { chord: ['Eb3', 'G3', 'Bb3', 'Eb4'], organ: ['Eb2', 'Bb2', 'G3'], bass: 'Eb2' },
    { chord: ['D3', 'F#3', 'A3', 'D4'], organ: ['D2', 'A2', 'F#3'], bass: 'D2' },
    // Section B — Vault of War / Catacomb of Famine / Pit of Pestilence / Sepulchre of Death
    { chord: ['C3', 'Eb3', 'G3', 'C4'], organ: ['C2', 'G2', 'Eb3'], bass: 'C2' },
    { chord: ['G3', 'Bb3', 'D4', 'G4'], organ: ['G2', 'D3', 'Bb3'], bass: 'G1' },
    { chord: ['D3', 'F#3', 'A3', 'D4'], organ: ['D2', 'A2', 'F#3'], bass: 'D2' },
    { chord: ['G3', 'Bb3', 'D4', 'G4'], organ: ['G2', 'D3', 'Bb3'], bass: 'G1' },
    { chord: ['Eb3', 'G3', 'Bb3', 'Eb4'], organ: ['Eb2', 'Bb2', 'G3'], bass: 'Eb2' },
    { chord: ['C3', 'Eb3', 'G3', 'C4'], organ: ['C2', 'G2', 'Eb3'], bass: 'C2' },
    { chord: ['D3', 'F#3', 'A3', 'D4'], organ: ['D2', 'A2', 'F#3'], bass: 'D2' },
    { chord: ['G3', 'Bb3', 'D4', 'G4'], organ: ['G2', 'D3', 'Bb3'], bass: 'G1' },
  ];

  const harpsNotes: NoteEvent[] = [];
  const organNotes: NoteEvent[] = [];
  const bassNotes: NoteEvent[] = [];
  const hits: PercussionEvent[] = [];

  bars.forEach((bar, i) => {
    const b = i * 4;
    harpsNotes.push(...arpeggio(b, 4, bar.chord, 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.68));
    organNotes.push(...padChord(b, 4, bar.organ, 0.46));
    bassNotes.push(
      { beat: b + 0.0, dur: 1.5, note: bar.bass, vel: 0.88 },
      { beat: b + 2.0, dur: 1.5, note: bar.bass, vel: 0.82 },
    );
    hits.push(
      { beat: b + 0.0, kind: 'war_drum', note: bar.bass, vel: 0.82 },
      { beat: b + 1.0, kind: 'snare', vel: 0.5 },
      { beat: b + 2.0, kind: 'war_drum', note: bar.bass, vel: 0.72 },
      { beat: b + 2.5, kind: 'snare', vel: 0.42 },
      { beat: b + 3.0, kind: 'snare', vel: 0.58 },
    );
  });

  const fiddleLead = melody(0, [
    ['G4', 1.0, 0.86], ['Bb4', 0.5, 0.86], ['D5', 0.5, 0.9], ['G5', 1.0, 0.92], ['F#5', 1.0, 0.88],
    ['G5', 1.5, 0.92], ['Eb5', 0.5, 0.86], ['Bb4', 2.0, 0.84],
    ['C5', 1.0, 0.88], ['Eb5', 1.0, 0.9], ['G5', 1.0, 0.92], ['Eb5', 1.0, 0.86],
    ['D5', 2.0, 0.9], ['F#5', 1.5, 0.92], [null, 0.5],
    ['G5', 1.0, 0.92], ['D5', 1.0, 0.86], ['Bb4', 1.0, 0.84], ['D5', 1.0, 0.88],
    ['C5', 1.5, 0.88], ['A4', 0.5, 0.84], ['F4', 2.0, 0.82],
    ['Bb4', 1.0, 0.86], ['G4', 1.0, 0.84], ['Eb5', 1.5, 0.9], ['D5', 0.5, 0.86],
    ['D5', 2.5, 0.9], [null, 1.5],
    // Section B
    ['Eb5', 1.0, 0.9], ['G5', 1.0, 0.92], ['C6', 1.5, 0.96], ['Bb5', 0.5, 0.9],
    ['G5', 1.5, 0.92], ['D5', 0.5, 0.86], ['Bb4', 2.0, 0.84],
    ['A5', 1.5, 0.94], ['F#5', 0.5, 0.88], ['D5', 2.0, 0.88],
    ['G5', 1.0, 0.92], ['Bb5', 1.0, 0.94], ['G5', 2.0, 0.9],
    ['Eb5', 1.0, 0.9], ['G5', 1.0, 0.92], ['Bb5', 1.5, 0.94], ['G5', 0.5, 0.88],
    ['C6', 1.5, 0.96], ['G5', 0.5, 0.9], ['Eb5', 2.0, 0.88],
    ['F#5', 1.0, 0.92], ['A5', 1.0, 0.94], ['D5', 1.0, 0.88], ['F#5', 1.0, 0.92],
    ['G5', 3.0, 0.94], [null, 1.0],
  ]);

  return {
    id: 'stronghold',
    name: 'Vaults of Security',
    zone: 'Stronghold of Security',
    unlockHint: 'Unlocked inside the Stronghold of Security beneath Barbarian Village',
    scope: 'f2p',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Gothic G-harmonic-minor cathedral organ, urgent harpsichord, fierce fiddle, and war drums.',
    channels: [
      { voice: 'fiddle', pan: 0.12, gain: 0.86, notes: fiddleLead },
      { voice: 'harpsichord', pan: -0.22, gain: 0.76, notes: harpsNotes },
      { voice: 'organ', pan: 0, gain: 0.72, notes: organNotes },
      { voice: 'bass', pan: -0.05, gain: 0.86, notes: bassNotes },
    ],
    percussion: { pan: 0, gain: 0.82, hits },
  };
}

// ===========================================================================
// 29. RUNE ESSENCE ("Runic Sanctum") — E Lydian ethereal celesta, harp & choir (35.7s)
// ===========================================================================
export function buildRuneEssence(): MusicTrackData {
  const bpm = 94;
  const beatsPerBar = 4;
  const totalBeats = 56; // 14 bars

  const bars: ReadonlyArray<{ chord: readonly string[]; pad: readonly string[]; bass: string }> = [
    { chord: ['E4', 'G#4', 'B4', 'D#5'], pad: ['E3', 'B3', 'G#4'], bass: 'E2' },
    { chord: ['F#4', 'A#4', 'C#5', 'F#5'], pad: ['F#3', 'C#4', 'A#4'], bass: 'F#2' },
    { chord: ['E4', 'G#4', 'B4', 'E5'], pad: ['E3', 'B3', 'G#4'], bass: 'E2' },
    { chord: ['B3', 'D#4', 'F#4', 'B4'], pad: ['B2', 'F#3', 'D#4'], bass: 'B1' },
    { chord: ['C#4', 'E4', 'G#4', 'C#5'], pad: ['C#3', 'G#3', 'E4'], bass: 'C#2' },
    { chord: ['A3', 'C#4', 'E4', 'A4'], pad: ['A2', 'E3', 'C#4'], bass: 'A1' },
    { chord: ['B3', 'D#4', 'F#4', 'B4'], pad: ['B2', 'F#3', 'D#4'], bass: 'B1' },
    // Section B — luminous Runecrafting Altar convergence
    { chord: ['F#4', 'A#4', 'C#5', 'F#5'], pad: ['F#3', 'C#4', 'A#4'], bass: 'F#2' },
    { chord: ['G#4', 'B4', 'D#5', 'G#5'], pad: ['G#3', 'D#4', 'B4'], bass: 'G#2' },
    { chord: ['E4', 'G#4', 'B4', 'E5'], pad: ['E3', 'B3', 'G#4'], bass: 'E2' },
    { chord: ['C#4', 'E4', 'G#4', 'C#5'], pad: ['C#3', 'G#3', 'E4'], bass: 'C#2' },
    { chord: ['F#4', 'A#4', 'C#5', 'F#5'], pad: ['F#3', 'C#4', 'A#4'], bass: 'F#2' },
    { chord: ['B3', 'D#4', 'F#4', 'B4'], pad: ['B2', 'F#3', 'D#4'], bass: 'B1' },
    { chord: ['E4', 'G#4', 'B4', 'E5'], pad: ['E3', 'B3', 'G#4'], bass: 'E2' },
  ];

  const harpNotes: NoteEvent[] = [];
  const choirNotes: NoteEvent[] = [];
  const chimeNotes: NoteEvent[] = [];
  const bassNotes: NoteEvent[] = [];

  bars.forEach((bar, i) => {
    const b = i * 4;
    harpNotes.push(...arpeggio(b, 4, bar.chord, 0.5, [0, 1, 2, 3, 2, 3, 1, 2], 0.64));
    choirNotes.push(...padChord(b, 4, bar.pad, 0.48));
    bassNotes.push({ beat: b, dur: 3.85, note: bar.bass, vel: 0.64 });
    if (i % 2 === 0) {
      chimeNotes.push({ beat: b + 0.0, dur: 2.6, note: bar.chord[3], vel: 0.44 });
    }
  });

  const celestaLead = melody(0, [
    ['B5', 1.5, 0.84], ['G#5', 0.5, 0.8], ['E5', 2.0, 0.8],
    ['A#5', 1.5, 0.88], ['F#5', 0.5, 0.82], ['C#5', 2.0, 0.82],
    ['B5', 1.0, 0.86], ['G#5', 1.0, 0.82], ['E5', 1.0, 0.8], ['B5', 1.0, 0.86],
    ['F#5', 2.5, 0.84], [null, 1.5],
    ['G#5', 1.5, 0.86], ['E5', 0.5, 0.82], ['C#5', 2.0, 0.8],
    ['E5', 1.0, 0.82], ['A5', 1.0, 0.86], ['C#6', 2.0, 0.9],
    ['B5', 2.5, 0.88], [null, 1.5],
    // Section B
    ['C#6', 1.5, 0.9], ['A#5', 0.5, 0.86], ['F#5', 2.0, 0.84],
    ['D#6', 1.5, 0.92], ['B5', 0.5, 0.88], ['G#5', 2.0, 0.86],
    ['E6', 1.5, 0.92], ['B5', 0.5, 0.86], ['G#5', 2.0, 0.84],
    ['C#6', 1.5, 0.9], ['G#5', 0.5, 0.84], ['E5', 2.0, 0.82],
    ['A#5', 1.5, 0.88], ['C#6', 0.5, 0.9], ['F#5', 2.0, 0.84],
    ['D#5', 1.0, 0.84], ['F#5', 1.0, 0.86], ['B5', 2.0, 0.88],
    ['G#5', 3.0, 0.88], [null, 1.0],
  ]);

  return {
    id: 'rune_essence',
    name: 'Runic Sanctum',
    zone: 'Rune Essence / RC Altars',
    unlockHint: 'Unlocked in the Rune Essence Mine & all 6 F2P Runecrafting Altars',
    scope: 'f2p',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Ethereal floating E-Lydian celesta sparkles, crystalline harp, chimes, and radiant altar choir.',
    channels: [
      { voice: 'celesta', pan: 0.16, gain: 0.88, notes: celestaLead },
      { voice: 'harp', pan: -0.2, gain: 0.82, notes: harpNotes },
      { voice: 'choir', pan: 0, gain: 0.74, notes: choirNotes },
      { voice: 'chime', pan: 0.24, gain: 0.56, notes: chimeNotes },
      { voice: 'bass', pan: -0.04, gain: 0.66, notes: bassNotes },
    ],
  };
}

// ===========================================================================
// 30. UNKNOWN LAND ("Draynor Crossroads") — Cozy-mysterious A-Dorian village theme (37.6s)
// ===========================================================================
export function buildUnknownLand(): MusicTrackData {
  const bpm = 102;
  const beatsPerBar = 4;
  const totalBeats = 64;

  const bars: ReadonlyArray<{ chord: readonly string[]; bass: string; bass2: string }> = [
    { chord: ['A3', 'C4', 'E4', 'A4'], bass: 'A2', bass2: 'E2' },
    { chord: ['D4', 'F#4', 'A4', 'D5'], bass: 'D2', bass2: 'A2' },
    { chord: ['G3', 'B3', 'D4', 'G4'], bass: 'G2', bass2: 'D2' },
    { chord: ['E3', 'G3', 'B3', 'E4'], bass: 'E2', bass2: 'B2' },
    { chord: ['A3', 'C4', 'E4', 'A4'], bass: 'A2', bass2: 'E2' },
    { chord: ['F3', 'A3', 'C4', 'F4'], bass: 'F2', bass2: 'C2' },
    { chord: ['D4', 'F4', 'A4', 'D5'], bass: 'D2', bass2: 'A2' },
    { chord: ['E3', 'G#3', 'B3', 'E4'], bass: 'E2', bass2: 'B2' },
    // Section B — Draynor Willow Pond & Market Square
    { chord: ['C4', 'E4', 'G4', 'C5'], bass: 'C2', bass2: 'G2' },
    { chord: ['G3', 'B3', 'D4', 'G4'], bass: 'G2', bass2: 'D2' },
    { chord: ['D4', 'F#4', 'A4', 'D5'], bass: 'D2', bass2: 'A2' },
    { chord: ['A3', 'C4', 'E4', 'A4'], bass: 'A2', bass2: 'E2' },
    { chord: ['F3', 'A3', 'C4', 'F4'], bass: 'F2', bass2: 'C2' },
    { chord: ['C4', 'E4', 'G4', 'C5'], bass: 'C2', bass2: 'G2' },
    { chord: ['E3', 'G#3', 'B3', 'E4'], bass: 'E2', bass2: 'B2' },
    { chord: ['A3', 'C4', 'E4', 'A4'], bass: 'A2', bass2: 'E2' },
  ];

  const luteNotes: NoteEvent[] = [];
  const harpsNotes: NoteEvent[] = [];
  const pizzNotes: NoteEvent[] = [];
  const bassNotes: NoteEvent[] = [];

  bars.forEach((bar, i) => {
    const b = i * 4;
    luteNotes.push(...arpeggio(b, 4, bar.chord, 0.5, [0, 2, 1, 3, 2, 1, 2, 3], 0.66));
    harpsNotes.push(
      { beat: b + 0.0, dur: 0.4, note: bar.chord[2], vel: 0.54 },
      { beat: b + 1.5, dur: 0.4, note: bar.chord[3], vel: 0.5 },
      { beat: b + 2.5, dur: 0.4, note: bar.chord[1], vel: 0.52 },
    );
    pizzNotes.push(
      { beat: b + 0.0, dur: 0.4, note: bar.chord[0], vel: 0.56 },
      { beat: b + 2.0, dur: 0.4, note: bar.chord[2], vel: 0.54 },
    );
    bassNotes.push(
      { beat: b + 0.0, dur: 1.85, note: bar.bass, vel: 0.74 },
      { beat: b + 2.0, dur: 1.85, note: bar.bass2, vel: 0.66 },
    );
  });

  const fluteLead = melody(0, [
    ['E5', 1.0, 0.82], ['C5', 0.5, 0.78], ['A4', 0.5, 0.76], ['B4', 1.0, 0.8], ['C5', 1.0, 0.82],
    ['D5', 1.5, 0.84], ['F#5', 0.5, 0.86], ['A4', 2.0, 0.8],
    ['B4', 1.0, 0.82], ['D5', 1.0, 0.84], ['G5', 1.5, 0.88], ['D5', 0.5, 0.82],
    ['E5', 2.5, 0.84], [null, 1.5],
    ['C5', 1.0, 0.82], ['E5', 1.0, 0.84], ['A5', 1.5, 0.88], ['G5', 0.5, 0.84],
    ['F5', 1.5, 0.86], ['C5', 0.5, 0.8], ['A4', 2.0, 0.78],
    ['D5', 1.0, 0.82], ['F5', 1.0, 0.84], ['E5', 1.0, 0.82], ['D5', 1.0, 0.82],
    ['E5', 2.5, 0.86], [null, 1.5],
    // Section B
    ['G5', 1.5, 0.88], ['E5', 0.5, 0.84], ['C5', 1.0, 0.8], ['E5', 1.0, 0.84],
    ['D5', 1.5, 0.86], ['B4', 0.5, 0.8], ['G4', 2.0, 0.78],
    ['F#5', 1.5, 0.88], ['D5', 0.5, 0.82], ['A4', 2.0, 0.8],
    ['C5', 1.0, 0.82], ['E5', 1.0, 0.86], ['A5', 2.0, 0.88],
    ['F5', 1.5, 0.86], ['C5', 0.5, 0.82], ['A4', 2.0, 0.8],
    ['G5', 1.5, 0.88], ['E5', 0.5, 0.84], ['C5', 2.0, 0.82],
    ['B4', 1.0, 0.82], ['D5', 1.0, 0.84], ['E5', 1.0, 0.86], ['G#5', 1.0, 0.88],
    ['A5', 3.0, 0.9], [null, 1.0],
  ]);

  return {
    id: 'unknown_land',
    name: 'Draynor Crossroads',
    zone: 'Draynor Village',
    unlockHint: 'Unlocked in Draynor Village Market, Bank & Willow Pond',
    scope: 'f2p',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Cozy-mysterious A-Dorian harpsichord, gentle flute, acoustic lute, and crisp pizzicato strings.',
    channels: [
      { voice: 'flute', pan: -0.14, gain: 0.84, notes: fluteLead },
      { voice: 'lute', pan: 0.22, gain: 0.82, notes: luteNotes },
      { voice: 'harpsichord', pan: -0.24, gain: 0.68, notes: harpsNotes },
      { voice: 'pizzicato', pan: 0.16, gain: 0.72, notes: pizzNotes },
      { voice: 'bass', pan: -0.05, gain: 0.76, notes: bassNotes },
    ],
  };
}

// ===========================================================================
// 31. DWARF THEME ("Halls of the Dwarves") — Stout C-Dorian Dwarven Mine march (34.3s)
// ===========================================================================
export function buildDwarfTheme(): MusicTrackData {
  const bpm = 112;
  const beatsPerBar = 4;
  const totalBeats = 64;

  const bars: ReadonlyArray<{ chord: readonly string[]; bass: string; fifth: string }> = [
    { chord: ['C3', 'G3', 'Eb4'], bass: 'C2', fifth: 'G1' },
    { chord: ['Bb2', 'F3', 'D4'], bass: 'Bb1', fifth: 'F1' },
    { chord: ['C3', 'G3', 'Eb4'], bass: 'C2', fifth: 'G1' },
    { chord: ['G2', 'D3', 'B3'], bass: 'G1', fifth: 'D2' },
    { chord: ['F2', 'C3', 'A3'], bass: 'F1', fifth: 'C2' },
    { chord: ['C3', 'G3', 'Eb4'], bass: 'C2', fifth: 'G1' },
    { chord: ['D3', 'A3', 'F4'], bass: 'D2', fifth: 'A1' },
    { chord: ['G2', 'D3', 'B3'], bass: 'G1', fifth: 'D2' },
    // Section B — Pickaxe & Forge Anvil Chorus
    { chord: ['Eb3', 'Bb3', 'G4'], bass: 'Eb2', fifth: 'Bb1' },
    { chord: ['Bb2', 'F3', 'D4'], bass: 'Bb1', fifth: 'F1' },
    { chord: ['F2', 'C3', 'A3'], bass: 'F1', fifth: 'C2' },
    { chord: ['C3', 'G3', 'Eb4'], bass: 'C2', fifth: 'G1' },
    { chord: ['Ab2', 'Eb3', 'C4'], bass: 'Ab1', fifth: 'Eb2' },
    { chord: ['F2', 'C3', 'A3'], bass: 'F1', fifth: 'C2' },
    { chord: ['G2', 'D3', 'B3'], bass: 'G1', fifth: 'D2' },
    { chord: ['C3', 'G3', 'Eb4'], bass: 'C2', fifth: 'G1' },
  ];

  const bassNotes: NoteEvent[] = [];
  const anvilChimes: NoteEvent[] = [];
  const hits: PercussionEvent[] = [];

  bars.forEach((bar, i) => {
    const b = i * 4;
    bassNotes.push(
      { beat: b + 0.0, dur: 0.85, note: bar.bass, vel: 0.9 },
      { beat: b + 1.0, dur: 0.85, note: bar.fifth, vel: 0.8 },
      { beat: b + 2.0, dur: 0.85, note: bar.bass, vel: 0.88 },
      { beat: b + 3.0, dur: 0.85, note: bar.fifth, vel: 0.82 },
    );
    // Rhythmic dwarven mining anvil ring on beats 2 & 4!
    anvilChimes.push(
      { beat: b + 1.0, dur: 0.45, note: 'G5', vel: 0.42 },
      { beat: b + 3.0, dur: 0.45, note: 'C6', vel: 0.46 },
    );
    hits.push(
      { beat: b + 0.0, kind: 'timpani', note: bar.bass, vel: 0.82 },
      { beat: b + 1.0, kind: 'rim', vel: 0.64 },
      { beat: b + 2.0, kind: 'frame_low', vel: 0.72 },
      { beat: b + 3.0, kind: 'rim', vel: 0.68 },
    );
  });

  const brassLead = melody(0, [
    ['C4', 1.0, 0.88], ['G4', 1.0, 0.9], ['Eb4', 1.0, 0.86], ['G4', 1.0, 0.9],
    ['F4', 1.5, 0.88], ['D4', 0.5, 0.84], ['Bb3', 2.0, 0.84],
    ['C4', 1.0, 0.88], ['Eb4', 1.0, 0.88], ['G4', 1.0, 0.92], ['A4', 1.0, 0.9],
    ['G4', 2.5, 0.9], [null, 1.5],
    ['A4', 1.0, 0.9], ['F4', 1.0, 0.86], ['C4', 1.0, 0.84], ['F4', 1.0, 0.88],
    ['G4', 1.5, 0.9], ['Eb4', 0.5, 0.86], ['C4', 2.0, 0.86],
    ['D4', 1.0, 0.88], ['F4', 1.0, 0.88], ['A4', 1.0, 0.9], ['F4', 1.0, 0.86],
    ['G4', 2.5, 0.92], [null, 1.5],
    // Section B
    ['Bb4', 1.5, 0.92], ['G4', 0.5, 0.88], ['Eb4', 1.0, 0.86], ['G4', 1.0, 0.88],
    ['F4', 1.5, 0.9], ['D4', 0.5, 0.86], ['Bb3', 2.0, 0.84],
    ['A4', 1.0, 0.9], ['C5', 1.0, 0.94], ['A4', 1.0, 0.9], ['F4', 1.0, 0.86],
    ['G4', 1.5, 0.92], ['Eb4', 0.5, 0.88], ['C4', 2.0, 0.88],
    ['Ab4', 1.5, 0.92], ['Eb4', 0.5, 0.88], ['C4', 2.0, 0.86],
    ['F4', 1.0, 0.88], ['A4', 1.0, 0.9], ['C5', 2.0, 0.94],
    ['B4', 1.0, 0.92], ['G4', 1.0, 0.9], ['D4', 1.0, 0.88], ['B4', 1.0, 0.92],
    ['C5', 3.0, 0.96], [null, 1.0],
  ]);

  const bagpipeHarmony = melody(32, [
    ['G4', 2.0, 0.68], ['Eb4', 2.0, 0.66],
    ['F4', 2.0, 0.68], ['D4', 2.0, 0.64],
    ['F4', 2.0, 0.7], ['A4', 2.0, 0.72],
    ['G4', 2.0, 0.72], ['C4', 2.0, 0.68],
    ['Eb4', 2.0, 0.7], ['Ab4', 2.0, 0.72],
    ['A4', 2.0, 0.72], ['F4', 2.0, 0.68],
    ['G4', 2.0, 0.74], ['D4', 2.0, 0.68],
    ['C4', 3.0, 0.76], [null, 1.0],
  ]);

  return {
    id: 'dwarf_theme',
    name: 'Halls of the Dwarves',
    zone: 'Dwarven Mine / Ice Mountain',
    unlockHint: 'Unlocked in the Dwarven Mine, Mining Guild & Ice Mountain',
    scope: 'f2p',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Stout marching C-Dorian dwarven horn fifths, highland bagpipe harmony, anvil chimes, and timpani.',
    channels: [
      { voice: 'brass', pan: -0.1, gain: 0.88, notes: brassLead },
      { voice: 'bagpipe', pan: 0.2, gain: 0.72, notes: bagpipeHarmony },
      { voice: 'chime', pan: 0.26, gain: 0.5, notes: anvilChimes },
      { voice: 'bass', pan: -0.04, gain: 0.9, notes: bassNotes },
    ],
    percussion: { pan: 0, gain: 0.8, hits },
  };
}

// ===========================================================================
// 32. GOBLIN VILLAGE ("Goblin Squabble") — Quirky Bb-Phrygian shawm & pizzicato (32.5s)
// ===========================================================================
export function buildGoblinVillage(): MusicTrackData {
  const bpm = 118;
  const beatsPerBar = 4;
  const totalBeats = 64;

  const bars: ReadonlyArray<{ pizz: readonly string[]; bass: string; bass2: string }> = [
    { pizz: ['Bb3', 'Db4', 'F4'], bass: 'Bb1', bass2: 'F2' },
    { pizz: ['Cb4', 'Eb4', 'Gb4'], bass: 'B1', bass2: 'Gb2' },
    { pizz: ['Bb3', 'Db4', 'F4'], bass: 'Bb1', bass2: 'F2' },
    { pizz: ['F3', 'A3', 'C4'], bass: 'F1', bass2: 'C2' },
    { pizz: ['Gb3', 'Bb3', 'Db4'], bass: 'Gb1', bass2: 'Db2' },
    { pizz: ['Eb3', 'Gb3', 'Bb3'], bass: 'Eb2', bass2: 'Bb1' },
    { pizz: ['C3', 'Eb3', 'Gb3'], bass: 'C2', bass2: 'Gb2' },
    { pizz: ['F3', 'A3', 'C4'], bass: 'F1', bass2: 'C2' },
    // Section B — Red Armor vs Green Armor Argument!
    { pizz: ['Eb3', 'Gb3', 'Bb3'], bass: 'Eb2', bass2: 'Bb1' },
    { pizz: ['Bb3', 'Db4', 'F4'], bass: 'Bb1', bass2: 'F2' },
    { pizz: ['F3', 'A3', 'C4'], bass: 'F1', bass2: 'C2' },
    { pizz: ['Bb3', 'Db4', 'F4'], bass: 'Bb1', bass2: 'F2' },
    { pizz: ['Gb3', 'Bb3', 'Db4'], bass: 'Gb1', bass2: 'Db2' },
    { pizz: ['Eb3', 'Gb3', 'Bb3'], bass: 'Eb2', bass2: 'Bb1' },
    { pizz: ['F3', 'A3', 'C4'], bass: 'F1', bass2: 'C2' },
    { pizz: ['Bb3', 'Db4', 'F4'], bass: 'Bb1', bass2: 'F2' },
  ];

  const pizzNotes: NoteEvent[] = [];
  const bassNotes: NoteEvent[] = [];
  const hits: PercussionEvent[] = [];

  bars.forEach((bar, i) => {
    const b = i * 4;
    // Bouncy mischievous goblin pizzicato stabs
    pizzNotes.push(
      { beat: b + 0.5, dur: 0.3, note: bar.pizz[0], vel: 0.72 },
      { beat: b + 1.0, dur: 0.3, note: bar.pizz[2], vel: 0.66 },
      { beat: b + 2.0, dur: 0.3, note: bar.pizz[1], vel: 0.7 },
      { beat: b + 2.5, dur: 0.3, note: bar.pizz[2], vel: 0.64 },
      { beat: b + 3.5, dur: 0.3, note: bar.pizz[0], vel: 0.74 },
    );
    bassNotes.push(
      { beat: b + 0.0, dur: 0.6, note: bar.bass, vel: 0.84 },
      { beat: b + 1.5, dur: 0.45, note: bar.bass2, vel: 0.72 },
      { beat: b + 2.0, dur: 0.6, note: bar.bass, vel: 0.8 },
      { beat: b + 3.0, dur: 0.5, note: bar.bass2, vel: 0.74 },
    );
    hits.push(
      { beat: b + 0.0, kind: 'frame_low', vel: 0.72 },
      { beat: b + 0.5, kind: 'rim', vel: 0.56 },
      { beat: b + 1.5, kind: 'frame_high', vel: 0.62 },
      { beat: b + 2.0, kind: 'rim', vel: 0.6 },
      { beat: b + 3.0, kind: 'frame_high', vel: 0.66 },
      { beat: b + 3.5, kind: 'rim', vel: 0.54 },
    );
  });

  // Note: use standard pitch names (B3 instead of Cb4) for guaranteed noteToFreq clarity
  const cleanPizz = pizzNotes.map((n) => ({
    ...n,
    note: n.note === 'Cb4' ? 'B3' : n.note,
  }));

  const woodwindLead = melody(0, [
    ['Bb4', 0.5, 0.84], ['Db5', 0.5, 0.86], ['F5', 0.5, 0.9], ['Db5', 0.5, 0.84], ['Bb4', 1.0, 0.84], ['F4', 1.0, 0.8],
    ['B4', 0.5, 0.86], ['Gb5', 0.5, 0.9], ['Eb5', 1.0, 0.86], ['B4', 2.0, 0.82],
    ['Bb4', 0.5, 0.84], ['F5', 0.5, 0.88], ['Db5', 0.5, 0.84], ['Bb4', 0.5, 0.82], ['Gb4', 1.0, 0.8], ['F4', 1.0, 0.82],
    ['A4', 1.0, 0.86], ['C5', 0.5, 0.86], ['A4', 0.5, 0.84], ['F4', 2.0, 0.82],
    ['Gb4', 0.5, 0.84], ['Bb4', 0.5, 0.86], ['Db5', 1.0, 0.88], ['Bb4', 1.0, 0.84], ['Gb4', 1.0, 0.82],
    ['Eb4', 0.5, 0.82], ['Gb4', 0.5, 0.84], ['Bb4', 1.0, 0.88], ['Gb4', 2.0, 0.84],
    ['C5', 0.5, 0.88], ['Eb5', 0.5, 0.9], ['Gb5', 1.0, 0.92], ['Eb5', 1.0, 0.86], ['C5', 1.0, 0.84],
    ['F5', 1.5, 0.9], ['C5', 0.5, 0.84], ['A4', 2.0, 0.84],
    // Section B
    ['Eb5', 0.5, 0.88], ['Gb5', 0.5, 0.9], ['Bb5', 1.0, 0.92], ['Gb5', 1.0, 0.88], ['Eb5', 1.0, 0.86],
    ['F5', 0.5, 0.9], ['Db5', 0.5, 0.86], ['Bb4', 1.0, 0.84], ['F4', 2.0, 0.82],
    ['A4', 0.5, 0.86], ['C5', 0.5, 0.88], ['F5', 1.0, 0.92], ['C5', 1.0, 0.86], ['A4', 1.0, 0.84],
    ['Bb4', 0.5, 0.88], ['Db5', 0.5, 0.88], ['F5', 2.0, 0.92], [null, 1.0],
    ['Gb5', 0.5, 0.92], ['Db5', 0.5, 0.88], ['Bb4', 1.0, 0.86], ['Gb4', 2.0, 0.84],
    ['Eb5', 0.5, 0.9], ['Bb4', 0.5, 0.86], ['Gb4', 1.0, 0.84], ['Eb4', 2.0, 0.82],
    ['F4', 0.5, 0.86], ['A4', 0.5, 0.88], ['C5', 1.0, 0.9], ['F5', 1.0, 0.92], ['A4', 1.0, 0.88],
    ['Bb4', 2.5, 0.92], [null, 1.5],
  ]);

  return {
    id: 'goblin_village',
    name: 'Goblin Squabble',
    zone: 'Goblin Village',
    unlockHint: 'Unlocked in Goblin Village north-west of Falador',
    scope: 'f2p',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Quirky comedic Bb-Phrygian nasal shawm, bouncy pizzicato, comical bass, and wooden rim percussion.',
    channels: [
      { voice: 'woodwind', pan: -0.14, gain: 0.88, notes: woodwindLead },
      { voice: 'pizzicato', pan: 0.22, gain: 0.82, notes: cleanPizz },
      { voice: 'bass', pan: -0.05, gain: 0.84, notes: bassNotes },
    ],
    percussion: { pan: 0.1, gain: 0.78, hits },
  };
}

// ===========================================================================
// 33. ARABIAN ("Scorpion Canyon") — Brisk G-Hijaz desert caravan theme (33.1s)
// ===========================================================================
export function buildArabian(): MusicTrackData {
  const bpm = 116;
  const beatsPerBar = 4;
  const totalBeats = 64;

  // G Hijaz scale: G Ab B C D Eb F G
  const bars: ReadonlyArray<{ chord: readonly string[]; bass: string }> = [
    { chord: ['G3', 'B3', 'D4', 'G4'], bass: 'G2' },
    { chord: ['Ab3', 'C4', 'Eb4', 'Ab4'], bass: 'Ab2' },
    { chord: ['G3', 'B3', 'D4', 'G4'], bass: 'G2' },
    { chord: ['F3', 'Ab3', 'C4', 'F4'], bass: 'F2' },
    { chord: ['G3', 'B3', 'D4', 'G4'], bass: 'G2' },
    { chord: ['C4', 'Eb4', 'G4', 'C5'], bass: 'C2' },
    { chord: ['Ab3', 'C4', 'Eb4', 'Ab4'], bass: 'Ab2' },
    { chord: ['G3', 'B3', 'D4', 'G4'], bass: 'G2' },
    // Section B — Shantay Pass & Citharede Cliffs
    { chord: ['C4', 'Eb4', 'G4', 'C5'], bass: 'C2' },
    { chord: ['F3', 'Ab3', 'C4', 'F4'], bass: 'F2' },
    { chord: ['Ab3', 'C4', 'Eb4', 'Ab4'], bass: 'Ab2' },
    { chord: ['G3', 'B3', 'D4', 'G4'], bass: 'G2' },
    { chord: ['C4', 'Eb4', 'G4', 'C5'], bass: 'C2' },
    { chord: ['Ab3', 'C4', 'Eb4', 'Ab4'], bass: 'Ab2' },
    { chord: ['F3', 'Ab3', 'C4', 'F4'], bass: 'F2' },
    { chord: ['G3', 'B3', 'D4', 'G4'], bass: 'G2' },
  ];

  const luteNotes: NoteEvent[] = [];
  const bassNotes: NoteEvent[] = [];
  const hits: PercussionEvent[] = [];

  bars.forEach((bar, i) => {
    const b = i * 4;
    luteNotes.push(...arpeggio(b, 4, bar.chord, 0.5, [0, 1, 2, 3, 2, 1, 2, 3], 0.66));
    bassNotes.push(
      { beat: b + 0.0, dur: 1.5, note: bar.bass, vel: 0.84 },
      { beat: b + 2.0, dur: 1.5, note: bar.bass, vel: 0.78 },
    );
    // Crisp Maqsum desert caravan beat
    hits.push(
      { beat: b + 0.0, kind: 'darbuka_doum', vel: 0.82 },
      { beat: b + 0.5, kind: 'darbuka_tek', vel: 0.6 },
      { beat: b + 1.5, kind: 'darbuka_tek', vel: 0.62 },
      { beat: b + 2.0, kind: 'darbuka_doum', vel: 0.78 },
      { beat: b + 3.0, kind: 'darbuka_tek', vel: 0.68 },
      { beat: b + 3.5, kind: 'tambourine', vel: 0.58 },
    );
  });

  const oudLead = melody(0, [
    ['G4', 0.5, 0.86], ['Ab4', 0.5, 0.84], ['B4', 1.0, 0.9], ['D5', 1.0, 0.92], ['B4', 1.0, 0.86],
    ['C5', 1.0, 0.9], ['Ab4', 1.0, 0.86], ['Eb4', 2.0, 0.84],
    ['G4', 0.5, 0.86], ['B4', 0.5, 0.88], ['D5', 1.0, 0.92], ['Eb5', 1.0, 0.92], ['D5', 1.0, 0.88],
    ['C5', 1.5, 0.88], ['Ab4', 0.5, 0.84], ['F4', 2.0, 0.84],
    ['G4', 1.0, 0.88], ['B4', 1.0, 0.9], ['D5', 1.0, 0.92], ['G5', 1.0, 0.94],
    ['Eb5', 1.5, 0.92], ['C5', 0.5, 0.86], ['G4', 2.0, 0.84],
    ['Ab4', 1.0, 0.88], ['C5', 1.0, 0.9], ['B4', 1.0, 0.88], ['Ab4', 1.0, 0.86],
    ['G4', 2.5, 0.9], [null, 1.5],
    // Section B
    ['C5', 1.0, 0.9], ['Eb5', 1.0, 0.92], ['G5', 1.5, 0.94], ['Eb5', 0.5, 0.88],
    ['F5', 1.5, 0.94], ['C5', 0.5, 0.88], ['Ab4', 2.0, 0.86],
    ['Eb5', 1.0, 0.9], ['C5', 1.0, 0.88], ['Ab4', 1.0, 0.86], ['C5', 1.0, 0.88],
    ['B4', 1.5, 0.9], ['D5', 0.5, 0.92], ['G4', 2.0, 0.86],
    ['G5', 1.5, 0.94], ['Eb5', 0.5, 0.88], ['C5', 2.0, 0.86],
    ['Ab4', 1.0, 0.88], ['C5', 1.0, 0.9], ['Eb5', 2.0, 0.92],
    ['D5', 1.0, 0.9], ['C5', 1.0, 0.88], ['Ab4', 1.0, 0.86], ['F4', 1.0, 0.84],
    ['G4', 3.0, 0.92], [null, 1.0],
  ]);

  const fluteAccent = melody(32, [
    [null, 2.0], ['G5', 1.5, 0.72], ['Eb5', 0.5, 0.68],
    ['F5', 2.0, 0.74], ['C5', 2.0, 0.68],
    ['Eb5', 2.0, 0.72], ['Ab4', 2.0, 0.68],
    ['B4', 2.0, 0.72], ['D5', 2.0, 0.74],
    ['C5', 2.0, 0.72], ['G5', 2.0, 0.76],
    ['Ab5', 2.0, 0.76], ['Eb5', 2.0, 0.72],
    ['F5', 2.0, 0.74], ['C5', 2.0, 0.7],
    ['B4', 1.0, 0.72], ['D5', 1.0, 0.74], ['G5', 2.0, 0.78],
  ]);

  return {
    id: 'arabian',
    name: 'Scorpion Canyon',
    zone: 'Al Kharid Mine / Shantay Pass',
    unlockHint: 'Unlocked at Al Kharid Mining Chasm, Shantay Pass & Citharede Abbey',
    scope: 'f2p',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Brisk G-Hijaz desert caravan oud melody, flute counterpoint, acoustic lute, and Maqsum darbuka.',
    channels: [
      { voice: 'oud', pan: -0.14, gain: 0.9, notes: oudLead },
      { voice: 'flute', pan: 0.22, gain: 0.74, notes: fluteAccent },
      { voice: 'lute', pan: 0.16, gain: 0.74, notes: luteNotes },
      { voice: 'bass', pan: -0.05, gain: 0.82, notes: bassNotes },
    ],
    percussion: { pan: 0, gain: 0.82, hits },
  };
}

// ===========================================================================
// 34. CAMDOZAAL ("Ancient Halls") — Reverent F#-Dorian 3/4 subterranean ruins (36.8s)
// ===========================================================================
export function buildCamdozaal(): MusicTrackData {
  const bpm = 88;
  const beatsPerBar = 3;
  const totalBeats = 54; // 18 bars of 3/4

  const bars: ReadonlyArray<{ chord: readonly string[]; pad: readonly string[]; bass: string }> = [
    { chord: ['F#3', 'C#4', 'F#4', 'A4'], pad: ['F#3', 'A3', 'C#4'], bass: 'F#2' },
    { chord: ['E3', 'B3', 'E4', 'G#4'], pad: ['E3', 'G#3', 'B3'], bass: 'E2' },
    { chord: ['D3', 'A3', 'D4', 'F#4'], pad: ['D3', 'F#3', 'A3'], bass: 'D2' },
    { chord: ['C#3', 'G#3', 'C#4', 'E4'], pad: ['C#3', 'E3', 'G#3'], bass: 'C#2' },
    { chord: ['B2', 'F#3', 'B3', 'D#4'], pad: ['B2', 'D#3', 'F#3'], bass: 'B1' },
    { chord: ['F#3', 'C#4', 'F#4', 'A4'], pad: ['F#3', 'A3', 'C#4'], bass: 'F#2' },
    { chord: ['G#3', 'D#4', 'G#4', 'B4'], pad: ['G#3', 'B3', 'D#4'], bass: 'G#2' },
    { chord: ['C#3', 'G#3', 'C#4', 'F4'], pad: ['C#3', 'F3', 'G#3'], bass: 'C#2' },
    { chord: ['F#3', 'C#4', 'F#4', 'A4'], pad: ['F#3', 'A3', 'C#4'], bass: 'F#2' },
    // Section B — Barronite Vault & Frozen Cove
    { chord: ['A3', 'E4', 'A4', 'C#5'], pad: ['A3', 'C#4', 'E4'], bass: 'A2' },
    { chord: ['E3', 'B3', 'E4', 'G#4'], pad: ['E3', 'G#3', 'B3'], bass: 'E2' },
    { chord: ['B2', 'F#3', 'B3', 'D#4'], pad: ['B2', 'D#3', 'F#3'], bass: 'B1' },
    { chord: ['F#3', 'C#4', 'F#4', 'A4'], pad: ['F#3', 'A3', 'C#4'], bass: 'F#2' },
    { chord: ['D3', 'A3', 'D4', 'F#4'], pad: ['D3', 'F#3', 'A3'], bass: 'D2' },
    { chord: ['A3', 'E4', 'A4', 'C#5'], pad: ['A3', 'C#4', 'E4'], bass: 'A2' },
    { chord: ['B2', 'F#3', 'B3', 'D#4'], pad: ['B2', 'D#3', 'F#3'], bass: 'B1' },
    { chord: ['C#3', 'G#3', 'C#4', 'F4'], pad: ['C#3', 'F3', 'G#3'], bass: 'C#2' },
    { chord: ['F#3', 'C#4', 'F#4', 'A4'], pad: ['F#3', 'A3', 'C#4'], bass: 'F#2' },
  ];

  const harpNotes: NoteEvent[] = [];
  const organNotes: NoteEvent[] = [];
  const choirNotes: NoteEvent[] = [];
  const bassNotes: NoteEvent[] = [];

  bars.forEach((bar, i) => {
    const b = i * 3;
    harpNotes.push(...arpeggio(b, 3, bar.chord, 0.5, [0, 1, 2, 3, 2, 1], 0.64));
    organNotes.push(...padChord(b, 3, bar.pad, 0.36));
    if (i >= 9) {
      choirNotes.push(...padChord(b, 3, bar.pad, 0.44));
    }
    bassNotes.push({ beat: b, dur: 2.85, note: bar.bass, vel: 0.72 });
  });

  const celestaLead = melody(0, [
    ['C#5', 1.5, 0.82], ['A4', 0.5, 0.78], ['F#4', 1.0, 0.76],
    ['G#4', 1.5, 0.8], ['B4', 1.5, 0.82],
    ['A4', 1.5, 0.82], ['F#4', 0.5, 0.78], ['D4', 1.0, 0.76],
    ['E4', 2.0, 0.78], ['G#4', 1.0, 0.78],
    ['F#4', 1.5, 0.82], ['B4', 1.5, 0.84],
    ['A4', 1.5, 0.84], ['C#5', 1.5, 0.86],
    ['D#5', 1.5, 0.86], ['B4', 1.5, 0.82],
    ['C#5', 2.0, 0.84], [null, 1.0],
    ['A4', 2.0, 0.82], ['F#4', 1.0, 0.78],
    // Section B
    ['E5', 1.5, 0.88], ['C#5', 0.5, 0.84], ['A4', 1.0, 0.82],
    ['B4', 1.5, 0.84], ['G#4', 0.5, 0.8], ['E4', 1.0, 0.78],
    ['F#4', 1.5, 0.84], ['B4', 0.5, 0.84], ['D#5', 1.0, 0.88],
    ['C#5', 2.0, 0.88], ['A4', 1.0, 0.82],
    ['F#5', 1.5, 0.9], ['D5', 0.5, 0.84], ['A4', 1.0, 0.82],
    ['E5', 1.5, 0.88], ['C#5', 0.5, 0.84], ['A4', 1.0, 0.82],
    ['D#5', 1.5, 0.88], ['B4', 1.5, 0.84],
    ['C#5', 1.5, 0.86], ['F5', 1.5, 0.88],
    ['F#5', 2.5, 0.9], [null, 0.5],
  ]);

  return {
    id: 'camdozaal',
    name: 'Ancient Halls',
    zone: 'Camdozaal / Corsair Cove',
    unlockHint: 'Unlocked in Ruins of Camdozaal, Asgarnian Ice Dungeon & Corsair Cove',
    scope: 'f2p',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Reverent F#-Dorian 3/4 echoing harp, crystalline celesta, cathedral choir, and deep ancient organ.',
    channels: [
      { voice: 'celesta', pan: 0.16, gain: 0.86, notes: celestaLead },
      { voice: 'harp', pan: -0.2, gain: 0.84, notes: harpNotes },
      { voice: 'organ', pan: 0, gain: 0.64, notes: organNotes },
      { voice: 'choir', pan: 0.1, gain: 0.68, notes: choirNotes },
      { voice: 'bass', pan: -0.04, gain: 0.72, notes: bassNotes },
    ],
  };
}

// ===========================================================================
// 35. ZANARIS ("Moonlit Zanaris") — Ethereal A-Lydian 3/4 Fairy Market waltz (33.75s)
// ===========================================================================
export function buildZanaris(): MusicTrackData {
  const bpm = 96;
  const beatsPerBar = 3;
  const totalBeats = 54; // 18 bars of 3/4

  // Dreamy A-Lydian (A B C# D# E F# G#) shimmering mushroom glade progression
  const bars: ReadonlyArray<{ chord: readonly string[]; pad: readonly string[]; bass: string }> = [
    { chord: ['A3', 'E4', 'A4', 'C#5'], pad: ['A3', 'C#4', 'E4'], bass: 'A2' },
    { chord: ['B3', 'F#4', 'B4', 'D#5'], pad: ['B3', 'D#4', 'F#4'], bass: 'B1' },
    { chord: ['A3', 'E4', 'A4', 'C#5'], pad: ['A3', 'C#4', 'E4'], bass: 'A2' },
    { chord: ['E3', 'B3', 'E4', 'G#4'], pad: ['E3', 'G#3', 'B3'], bass: 'E2' },
    { chord: ['F#3', 'C#4', 'F#4', 'A4'], pad: ['F#3', 'A3', 'C#4'], bass: 'F#2' },
    { chord: ['B3', 'F#4', 'B4', 'D#5'], pad: ['B3', 'D#4', 'F#4'], bass: 'B1' },
    { chord: ['D4', 'A4', 'D5', 'F#5'], pad: ['D3', 'F#3', 'A3'], bass: 'D2' },
    { chord: ['E3', 'B3', 'E4', 'G#4'], pad: ['E3', 'G#3', 'B3'], bass: 'E2' },
    { chord: ['A3', 'E4', 'A4', 'C#5'], pad: ['A3', 'C#4', 'E4'], bass: 'A2' },
    // Section B — Fairy Ring Starlight Dance
    { chord: ['B3', 'F#4', 'B4', 'D#5'], pad: ['B3', 'D#4', 'F#4'], bass: 'B1' },
    { chord: ['C#4', 'G#4', 'C#5', 'E5'], pad: ['C#3', 'E3', 'G#3'], bass: 'C#2' },
    { chord: ['A3', 'E4', 'A4', 'C#5'], pad: ['A3', 'C#4', 'E4'], bass: 'A2' },
    { chord: ['E3', 'B3', 'E4', 'G#4'], pad: ['E3', 'G#3', 'B3'], bass: 'E2' },
    { chord: ['F#3', 'C#4', 'F#4', 'A4'], pad: ['F#3', 'A3', 'C#4'], bass: 'F#2' },
    { chord: ['B3', 'F#4', 'B4', 'D#5'], pad: ['B3', 'D#4', 'F#4'], bass: 'B1' },
    { chord: ['E3', 'B3', 'E4', 'G#4'], pad: ['E3', 'G#3', 'B3'], bass: 'E2' },
    { chord: ['B3', 'F#4', 'B4', 'D#5'], pad: ['B3', 'D#4', 'F#4'], bass: 'B1' },
    { chord: ['A3', 'E4', 'A4', 'C#5'], pad: ['A3', 'C#4', 'E4'], bass: 'A2' },
  ];

  const harpNotes: NoteEvent[] = [];
  const choirNotes: NoteEvent[] = [];
  const chimeNotes: NoteEvent[] = [];
  const bassNotes: NoteEvent[] = [];
  const hits: PercussionEvent[] = [];

  bars.forEach((bar, i) => {
    const b = i * 3;
    harpNotes.push(...arpeggio(b, 3, bar.chord, 0.5, [0, 1, 2, 3, 2, 1], 0.66));
    choirNotes.push(...padChord(b, 3, bar.pad, i >= 9 ? 0.46 : 0.36));
    bassNotes.push({ beat: b, dur: 2.85, note: bar.bass, vel: 0.64 });
    if (i % 2 === 0) {
      chimeNotes.push({ beat: b, dur: 2.2, note: bar.chord[3], vel: 0.42 });
      hits.push({ beat: b + 1.5, kind: 'triangle_bell', note: 'E7', vel: 0.36 });
    }
  });

  const celestaLead = melody(0, [
    ['E5', 1.5, 0.84], ['C#5', 0.5, 0.8], ['A4', 1.0, 0.78],
    ['D#5', 1.5, 0.88], ['F#5', 0.5, 0.88], ['B4', 1.0, 0.8],
    ['C#5', 1.5, 0.84], ['E5', 0.5, 0.84], ['A5', 1.0, 0.88],
    ['G#5', 2.0, 0.86], ['E5', 1.0, 0.8],
    ['F#5', 1.5, 0.86], ['C#5', 0.5, 0.8], ['A4', 1.0, 0.78],
    ['D#5', 1.5, 0.88], ['B4', 0.5, 0.82], ['F#4', 1.0, 0.78],
    ['A4', 1.0, 0.82], ['D5', 1.0, 0.86], ['F#5', 1.0, 0.88],
    ['E5', 2.0, 0.86], ['B4', 1.0, 0.8],
    ['C#5', 2.5, 0.86], [null, 0.5],
    // Section B
    ['F#5', 1.5, 0.9], ['D#5', 0.5, 0.86], ['B4', 1.0, 0.82],
    ['G#5', 1.5, 0.92], ['E5', 0.5, 0.86], ['C#5', 1.0, 0.82],
    ['A5', 1.5, 0.94], ['E5', 0.5, 0.86], ['C#5', 1.0, 0.82],
    ['G#5', 2.0, 0.9], ['B4', 1.0, 0.82],
    ['F#5', 1.5, 0.9], ['A5', 0.5, 0.92], ['C#6', 1.0, 0.94],
    ['B5', 1.5, 0.92], ['F#5', 0.5, 0.86], ['D#5', 1.0, 0.84],
    ['E5', 1.5, 0.88], ['G#5', 1.5, 0.9],
    ['F#5', 1.5, 0.88], ['D#5', 1.5, 0.86],
    ['E5', 2.5, 0.9], [null, 0.5],
  ]);

  const fluteDescant = melody(27, [
    ['B5', 1.5, 0.72], ['F#5', 1.5, 0.68],
    ['C#6', 1.5, 0.74], ['G#5', 1.5, 0.7],
    ['E5', 1.5, 0.7], ['A5', 1.5, 0.74],
    ['B5', 2.0, 0.72], [null, 1.0],
    ['A5', 1.5, 0.74], ['F#5', 1.5, 0.7],
    ['D#5', 1.5, 0.72], ['B5', 1.5, 0.74],
    ['G#5', 2.0, 0.72], ['E5', 1.0, 0.68],
    ['F#5', 2.0, 0.72], ['D#5', 1.0, 0.68],
    ['A5', 2.5, 0.76], [null, 0.5],
  ]);

  return {
    id: 'zanaris',
    name: 'Moonlit Zanaris',
    zone: 'Zanaris Fairy Market',
    unlockHint: 'Unlocked inside the Moonlit Zanaris Mushroom Glade (Lost City)',
    scope: 'f2p',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Shimmering A-Lydian 3/4 celesta, silver harp, fairy flute, crystal chimes, and moonlit choir.',
    channels: [
      { voice: 'celesta', pan: 0.14, gain: 0.88, notes: celestaLead },
      { voice: 'flute', pan: -0.18, gain: 0.76, notes: fluteDescant },
      { voice: 'harp', pan: 0.24, gain: 0.84, notes: harpNotes },
      { voice: 'choir', pan: 0, gain: 0.68, notes: choirNotes },
      { voice: 'chime', pan: -0.24, gain: 0.52, notes: chimeNotes },
      { voice: 'bass', pan: -0.04, gain: 0.64, notes: bassNotes },
    ],
    percussion: { pan: 0.12, gain: 0.52, hits },
  };
}

// ===========================================================================
// 36. KBD LAIR ("Lair of Three Heads") — Ferocious D-Phrygian boss anthem (34.3s)
// ===========================================================================
export function buildKbdLair(): MusicTrackData {
  const bpm = 126;
  const beatsPerBar = 4;
  const totalBeats = 72; // 18 bars

  const bars: ReadonlyArray<{ chord: readonly string[]; bass: string; drum: string }> = [
    { chord: ['D3', 'A3', 'F4'], bass: 'D2', drum: 'D2' },
    { chord: ['Eb3', 'Bb3', 'G4'], bass: 'Eb2', drum: 'Eb2' },
    { chord: ['D3', 'A3', 'F4'], bass: 'D2', drum: 'D2' },
    { chord: ['C3', 'G3', 'Eb4'], bass: 'C2', drum: 'C2' },
    { chord: ['Bb2', 'F3', 'D4'], bass: 'Bb1', drum: 'Bb1' },
    { chord: ['Eb3', 'Bb3', 'G4'], bass: 'Eb2', drum: 'Eb2' },
    { chord: ['A2', 'E3', 'C#4'], bass: 'A1', drum: 'A1' },
    { chord: ['A2', 'E3', 'C#4'], bass: 'A1', drum: 'A1' },
    { chord: ['D3', 'A3', 'F4'], bass: 'D2', drum: 'D2' },
    // Section B — Three-Headed Dragonfire Fury!
    { chord: ['G2', 'D3', 'Bb3'], bass: 'G1', drum: 'G1' },
    { chord: ['Eb3', 'Bb3', 'G4'], bass: 'Eb2', drum: 'Eb2' },
    { chord: ['D3', 'A3', 'F4'], bass: 'D2', drum: 'D2' },
    { chord: ['A2', 'E3', 'C#4'], bass: 'A1', drum: 'A1' },
    { chord: ['Bb2', 'F3', 'D4'], bass: 'Bb1', drum: 'Bb1' },
    { chord: ['G2', 'D3', 'Bb3'], bass: 'G1', drum: 'G1' },
    { chord: ['Eb3', 'Bb3', 'G4'], bass: 'Eb2', drum: 'Eb2' },
    { chord: ['A2', 'E3', 'C#4'], bass: 'A1', drum: 'A1' },
    { chord: ['D3', 'A3', 'F4'], bass: 'D2', drum: 'D2' },
  ];

  const organNotes: NoteEvent[] = [];
  const stringNotes: NoteEvent[] = [];
  const choirNotes: NoteEvent[] = [];
  const bassNotes: NoteEvent[] = [];
  const hits: PercussionEvent[] = [];

  bars.forEach((bar, i) => {
    const b = i * 4;
    organNotes.push(...padChord(b, 4, bar.chord, 0.56));
    stringNotes.push(
      { beat: b + 0.0, dur: 0.4, note: bar.chord[0], vel: 0.72 },
      { beat: b + 0.5, dur: 0.4, note: bar.chord[2], vel: 0.64 },
      { beat: b + 1.0, dur: 0.4, note: bar.chord[1], vel: 0.68 },
      { beat: b + 1.5, dur: 0.4, note: bar.chord[2], vel: 0.66 },
      { beat: b + 2.0, dur: 0.4, note: bar.chord[0], vel: 0.74 },
      { beat: b + 2.5, dur: 0.4, note: bar.chord[2], vel: 0.64 },
      { beat: b + 3.0, dur: 0.4, note: bar.chord[1], vel: 0.7 },
      { beat: b + 3.5, dur: 0.4, note: bar.chord[2], vel: 0.72 },
    );
    if (i >= 9) {
      choirNotes.push(...padChord(b, 4, bar.chord, 0.54));
    }
    bassNotes.push(
      { beat: b + 0.0, dur: 0.9, note: bar.bass, vel: 0.94 },
      { beat: b + 1.0, dur: 0.9, note: bar.bass, vel: 0.84 },
      { beat: b + 2.0, dur: 0.9, note: bar.bass, vel: 0.92 },
      { beat: b + 3.0, dur: 0.9, note: bar.bass, vel: 0.88 },
    );
    hits.push(
      { beat: b + 0.0, kind: 'war_drum', note: bar.drum, vel: 0.96 },
      { beat: b + 0.0, kind: 'timpani', note: bar.drum, vel: 0.84 },
      { beat: b + 1.0, kind: 'snare', vel: 0.66 },
      { beat: b + 1.5, kind: 'war_drum', note: bar.drum, vel: 0.74 },
      { beat: b + 2.0, kind: 'war_drum', note: bar.drum, vel: 0.9 },
      { beat: b + 3.0, kind: 'snare', vel: 0.74 },
      { beat: b + 3.5, kind: 'timpani', note: bar.drum, vel: 0.78 },
    );
  });

  const brassLead = melody(0, [
    ['D4', 1.0, 0.92], ['F4', 0.5, 0.9], ['A4', 0.5, 0.94], ['D5', 1.5, 0.96], ['C5', 0.5, 0.9],
    ['Bb4', 1.5, 0.94], ['G4', 0.5, 0.88], ['Eb4', 2.0, 0.9],
    ['F4', 1.0, 0.9], ['A4', 1.0, 0.92], ['D5', 1.0, 0.96], ['A4', 1.0, 0.9],
    ['G4', 1.5, 0.92], ['Eb4', 0.5, 0.88], ['C4', 2.0, 0.88],
    ['D4', 1.0, 0.9], ['F4', 1.0, 0.92], ['Bb4', 2.0, 0.94],
    ['Bb4', 1.0, 0.92], ['G4', 1.0, 0.9], ['Eb4', 2.0, 0.9],
    ['E4', 1.0, 0.92], ['A4', 1.0, 0.94], ['C#5', 2.0, 0.96],
    ['E5', 1.5, 0.96], ['C#5', 0.5, 0.92], ['A4', 2.0, 0.92],
    ['D5', 3.0, 0.96], [null, 1.0],
    // Section B
    ['Bb4', 1.0, 0.94], ['D5', 1.0, 0.96], ['G5', 2.0, 0.98],
    ['G5', 1.5, 0.96], ['Eb5', 0.5, 0.92], ['Bb4', 2.0, 0.9],
    ['F5', 1.5, 0.96], ['D5', 0.5, 0.92], ['A4', 2.0, 0.9],
    ['E5', 1.5, 0.96], ['C#5', 0.5, 0.92], ['A4', 2.0, 0.9],
    ['D5', 1.0, 0.94], ['F5', 1.0, 0.96], ['D5', 1.0, 0.94], ['Bb4', 1.0, 0.9],
    ['G4', 1.0, 0.92], ['Bb4', 1.0, 0.94], ['D5', 2.0, 0.96],
    ['Eb5', 1.5, 0.96], ['Bb4', 0.5, 0.92], ['G4', 2.0, 0.9],
    ['A4', 1.0, 0.94], ['C#5', 1.0, 0.96], ['E5', 1.0, 0.98], ['A5', 1.0, 0.98],
    ['D5', 3.0, 0.98], [null, 1.0],
  ]);

  return {
    id: 'kbd_lair',
    name: 'Lair of Three Heads',
    zone: "King Black Dragon / Taverley Dungeon",
    unlockHint: "Unlocked inside the King Black Dragon's Lair & Taverley Dungeon",
    scope: 'f2p',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Ferocious D-Phrygian dragon-boss brass fanfare, gothic cathedral organ, dark choir, and relentless war drums.',
    channels: [
      { voice: 'brass', pan: 0.06, gain: 0.94, notes: brassLead },
      { voice: 'organ', pan: -0.14, gain: 0.78, notes: organNotes },
      { voice: 'pizzicato', pan: 0.22, gain: 0.7, notes: stringNotes },
      { voice: 'choir', pan: 0, gain: 0.74, notes: choirNotes },
      { voice: 'bass', pan: -0.04, gain: 0.94, notes: bassNotes },
    ],
    percussion: { pan: 0, gain: 0.96, hits },
  };
}

// ===========================================================================
// 37. TZHAAR FIGHT CAVE ("Fire of the Jad") — Tribal volcanic E-Phrygian boss anthem (33.2s)
// ===========================================================================
export function buildTzhaarFightCave(): MusicTrackData {
  const bpm = 130;
  const beatsPerBar = 4;
  const totalBeats = 72; // 18 bars

  const bars: ReadonlyArray<{ chord: readonly string[]; bass: string; drum: string }> = [
    { chord: ['E3', 'B3', 'G4'], bass: 'E2', drum: 'E2' },
    { chord: ['F3', 'C4', 'Ab4'], bass: 'F2', drum: 'F2' },
    { chord: ['E3', 'B3', 'G4'], bass: 'E2', drum: 'E2' },
    { chord: ['D3', 'A3', 'F4'], bass: 'D2', drum: 'D2' },
    { chord: ['E3', 'B3', 'G4'], bass: 'E2', drum: 'E2' },
    { chord: ['F3', 'C4', 'A4'], bass: 'F2', drum: 'F2' },
    { chord: ['G3', 'D4', 'Bb4'], bass: 'G2', drum: 'G2' },
    { chord: ['F3', 'C4', 'A4'], bass: 'F2', drum: 'F2' },
    { chord: ['E3', 'B3', 'G#4'], bass: 'E2', drum: 'E2' },
    // Section B — TzTok-Jad Volcanic Climax!
    { chord: ['A2', 'E3', 'C4'], bass: 'A1', drum: 'A1' },
    { chord: ['F3', 'C4', 'A4'], bass: 'F2', drum: 'F2' },
    { chord: ['G3', 'D4', 'Bb4'], bass: 'G2', drum: 'G2' },
    { chord: ['E3', 'B3', 'G#4'], bass: 'E2', drum: 'E2' },
    { chord: ['F3', 'C4', 'A4'], bass: 'F2', drum: 'F2' },
    { chord: ['D3', 'A3', 'F4'], bass: 'D2', drum: 'D2' },
    { chord: ['C3', 'G3', 'E4'], bass: 'C2', drum: 'C2' },
    { chord: ['F3', 'C4', 'A4'], bass: 'F2', drum: 'F2' },
    { chord: ['E3', 'B3', 'G#4'], bass: 'E2', drum: 'E2' },
  ];

  const ostinatoNotes: NoteEvent[] = [];
  const organNotes: NoteEvent[] = [];
  const bassNotes: NoteEvent[] = [];
  const hits: PercussionEvent[] = [];

  bars.forEach((bar, i) => {
    const b = i * 4;
    organNotes.push(...padChord(b, 4, bar.chord, 0.52));
    // Frantic volcanic marimba + oud-like obsidian 8th-note ostinato!
    for (let s = 0; s < 8; s++) {
      const note = bar.chord[s % 3];
      ostinatoNotes.push({
        beat: b + s * 0.5,
        dur: 0.36,
        note,
        vel: s % 2 === 0 ? 0.8 : 0.62,
      });
    }
    bassNotes.push(
      { beat: b + 0.0, dur: 0.85, note: bar.bass, vel: 0.94 },
      { beat: b + 1.0, dur: 0.45, note: bar.bass, vel: 0.78 },
      { beat: b + 1.5, dur: 0.45, note: bar.bass, vel: 0.82 },
      { beat: b + 2.0, dur: 0.85, note: bar.bass, vel: 0.92 },
      { beat: b + 3.0, dur: 0.85, note: bar.bass, vel: 0.86 },
    );
    // Thunderous tribal TzHaar obsidian war-drums & darbuka fury!
    hits.push(
      { beat: b + 0.0, kind: 'war_drum', note: bar.drum, vel: 0.98 },
      { beat: b + 0.0, kind: 'timpani', note: bar.drum, vel: 0.84 },
      { beat: b + 0.5, kind: 'darbuka_tek', vel: 0.64 },
      { beat: b + 1.0, kind: 'war_drum', note: bar.drum, vel: 0.78 },
      { beat: b + 1.5, kind: 'war_drum', note: bar.drum, vel: 0.86 },
      { beat: b + 2.0, kind: 'darbuka_doum', vel: 0.9 },
      { beat: b + 2.5, kind: 'rim', vel: 0.7 },
      { beat: b + 3.0, kind: 'war_drum', note: bar.drum, vel: 0.92 },
      { beat: b + 3.5, kind: 'snare', vel: 0.74 },
    );
  });

  const brassLead = melody(0, [
    ['E4', 1.0, 0.94], ['G4', 0.5, 0.9], ['B4', 0.5, 0.94], ['E5', 1.5, 0.98], ['D5', 0.5, 0.9],
    ['C5', 1.5, 0.94], ['Ab4', 0.5, 0.9], ['F4', 2.0, 0.9],
    ['G4', 1.0, 0.92], ['B4', 1.0, 0.94], ['E5', 2.0, 0.96],
    ['F4', 1.0, 0.9], ['A4', 1.0, 0.92], ['D5', 2.0, 0.94],
    ['E4', 1.0, 0.92], ['B4', 1.0, 0.94], ['G4', 1.0, 0.9], ['E4', 1.0, 0.88],
    ['F4', 1.0, 0.92], ['A4', 1.0, 0.94], ['C5', 2.0, 0.96],
    ['Bb4', 1.5, 0.96], ['G4', 0.5, 0.9], ['D4', 2.0, 0.9],
    ['C5', 1.5, 0.94], ['A4', 0.5, 0.9], ['F4', 2.0, 0.9],
    ['G#4', 1.5, 0.94], ['B4', 0.5, 0.94], ['E5', 2.0, 0.98],
    // Section B — Fight Cave Final Wave!
    ['A4', 1.0, 0.94], ['C5', 1.0, 0.96], ['E5', 2.0, 0.98],
    ['F5', 1.5, 0.98], ['C5', 0.5, 0.92], ['A4', 2.0, 0.92],
    ['G5', 1.5, 0.98], ['D5', 0.5, 0.92], ['Bb4', 2.0, 0.92],
    ['E5', 1.5, 0.96], ['B4', 0.5, 0.92], ['G#4', 2.0, 0.92],
    ['F5', 1.0, 0.96], ['E5', 1.0, 0.94], ['D5', 1.0, 0.94], ['C5', 1.0, 0.92],
    ['D5', 1.5, 0.96], ['A4', 0.5, 0.9], ['F4', 2.0, 0.9],
    ['E5', 1.5, 0.96], ['C5', 0.5, 0.92], ['G4', 2.0, 0.9],
    ['F5', 1.0, 0.96], ['C5', 1.0, 0.94], ['A4', 1.0, 0.92], ['F4', 1.0, 0.9],
    ['E5', 3.0, 0.98], [null, 1.0],
  ]);

  return {
    id: 'tzhaar_fight_cave',
    name: 'Fire of the Jad',
    zone: 'TzHaar Fight Cave',
    unlockHint: 'Unlocked inside the volcanic TzHaar Fight Cave beneath Karamja Volcano',
    scope: 'f2p',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Thunderous tribal volcanic war drums, low obsidian brass, frantic marimba ostinato, and fiery organ.',
    channels: [
      { voice: 'brass', pan: 0.06, gain: 0.94, notes: brassLead },
      { voice: 'marimba', pan: 0.24, gain: 0.82, notes: ostinatoNotes },
      { voice: 'organ', pan: -0.18, gain: 0.72, notes: organNotes },
      { voice: 'bass', pan: -0.04, gain: 0.94, notes: bassNotes },
    ],
    percussion: { pan: 0, gain: 0.98, hits },
  };
}

// ===========================================================================
// 38. GOD WARS ("Strength of Bandos") — Heroic icy C-minor fortress anthem (32.5s)
// ===========================================================================
export function buildGodWars(): MusicTrackData {
  const bpm = 118;
  const beatsPerBar = 4;
  const totalBeats = 64; // 16 bars

  const bars: ReadonlyArray<{ chord: readonly string[]; bass: string; drum: string }> = [
    { chord: ['C3', 'G3', 'Eb4'], bass: 'C2', drum: 'C2' },
    { chord: ['Ab2', 'Eb3', 'C4'], bass: 'Ab1', drum: 'Ab1' },
    { chord: ['Bb2', 'F3', 'D4'], bass: 'Bb1', drum: 'Bb1' },
    { chord: ['C3', 'G3', 'Eb4'], bass: 'C2', drum: 'C2' },
    { chord: ['F2', 'C3', 'Ab3'], bass: 'F1', drum: 'F1' },
    { chord: ['C3', 'G3', 'Eb4'], bass: 'C2', drum: 'C2' },
    { chord: ['Ab2', 'Eb3', 'C4'], bass: 'Ab1', drum: 'Ab1' },
    { chord: ['G2', 'D3', 'B3'], bass: 'G1', drum: 'G1' },
    // Section B — Bandos Stronghold Battle Choir!
    { chord: ['Eb3', 'Bb3', 'G4'], bass: 'Eb2', drum: 'Eb2' },
    { chord: ['Bb2', 'F3', 'D4'], bass: 'Bb1', drum: 'Bb1' },
    { chord: ['C3', 'G3', 'Eb4'], bass: 'C2', drum: 'C2' },
    { chord: ['Ab2', 'Eb3', 'C4'], bass: 'Ab1', drum: 'Ab1' },
    { chord: ['F2', 'C3', 'Ab3'], bass: 'F1', drum: 'F1' },
    { chord: ['G2', 'D3', 'B3'], bass: 'G1', drum: 'G1' },
    { chord: ['Ab2', 'Eb3', 'C4'], bass: 'Ab1', drum: 'Ab1' },
    { chord: ['G2', 'D3', 'B3'], bass: 'G1', drum: 'G1' },
  ];

  const choirNotes: NoteEvent[] = [];
  const stringNotes: NoteEvent[] = [];
  const bassNotes: NoteEvent[] = [];
  const hits: PercussionEvent[] = [];

  bars.forEach((bar, i) => {
    const b = i * 4;
    choirNotes.push(...padChord(b, 4, bar.chord, i >= 8 ? 0.62 : 0.48));
    stringNotes.push(...padChord(b, 4, bar.chord, 0.56));
    bassNotes.push(
      { beat: b + 0.0, dur: 1.4, note: bar.bass, vel: 0.94 },
      { beat: b + 1.5, dur: 0.45, note: bar.bass, vel: 0.8 },
      { beat: b + 2.0, dur: 1.8, note: bar.bass, vel: 0.9 },
    );
    // Booming fortress war-drums & martial snare march!
    hits.push(
      { beat: b + 0.0, kind: 'war_drum', note: bar.drum, vel: 0.96 },
      { beat: b + 0.0, kind: 'timpani', note: bar.drum, vel: 0.86 },
      { beat: b + 1.0, kind: 'snare', vel: 0.64 },
      { beat: b + 1.5, kind: 'war_drum', note: bar.drum, vel: 0.8 },
      { beat: b + 2.0, kind: 'war_drum', note: bar.drum, vel: 0.9 },
      { beat: b + 3.0, kind: 'snare', vel: 0.72 },
      { beat: b + 3.5, kind: 'snare', vel: 0.62 },
    );
  });

  const hornLead = melody(0, [
    ['C4', 1.5, 0.92], ['G4', 0.5, 0.94], ['Eb4', 1.0, 0.9], ['G4', 1.0, 0.94],
    ['Ab4', 1.5, 0.96], ['G4', 0.5, 0.92], ['Eb4', 2.0, 0.9],
    ['F4', 1.5, 0.94], ['Bb4', 0.5, 0.96], ['F4', 1.0, 0.92], ['D4', 1.0, 0.9],
    ['C4', 2.5, 0.94], [null, 1.5],
    ['F4', 1.0, 0.92], ['Ab4', 1.0, 0.96], ['C5', 1.5, 0.98], ['Ab4', 0.5, 0.92],
    ['G4', 1.5, 0.94], ['Eb4', 0.5, 0.9], ['C4', 2.0, 0.9],
    ['Ab4', 1.5, 0.96], ['Eb4', 0.5, 0.9], ['C4', 2.0, 0.9],
    ['G4', 2.5, 0.96], [null, 1.5],
    // Section B — General Graardor War Charge!
    ['Bb4', 1.5, 0.96], ['G4', 0.5, 0.92], ['Eb4', 1.0, 0.9], ['G4', 1.0, 0.94],
    ['F4', 1.5, 0.94], ['D4', 0.5, 0.9], ['Bb3', 2.0, 0.9],
    ['C5', 1.5, 0.98], ['G4', 0.5, 0.94], ['Eb4', 2.0, 0.92],
    ['Ab4', 1.5, 0.96], ['C5', 0.5, 0.98], ['Eb5', 2.0, 0.98],
    ['F5', 1.5, 0.98], ['C5', 0.5, 0.94], ['Ab4', 2.0, 0.92],
    ['G5', 1.5, 0.98], ['D5', 0.5, 0.94], ['B4', 2.0, 0.94],
    ['Ab4', 1.0, 0.96], ['C5', 1.0, 0.98], ['Eb5', 1.0, 0.98], ['C5', 1.0, 0.94],
    ['G4', 1.5, 0.96], ['B4', 0.5, 0.96], ['D5', 2.0, 0.98],
  ]);

  const bagpipeCall = melody(32, [
    ['G4', 2.0, 0.72], ['Eb4', 2.0, 0.68],
    ['F4', 2.0, 0.72], ['Bb4', 2.0, 0.74],
    ['G4', 2.0, 0.74], ['C5', 2.0, 0.76],
    ['Ab4', 2.0, 0.74], ['Eb4', 2.0, 0.7],
    ['C5', 2.0, 0.76], ['Ab4', 2.0, 0.72],
    ['B4', 2.0, 0.76], ['G4', 2.0, 0.72],
    ['C5', 2.0, 0.76], ['Eb5', 2.0, 0.78],
    ['D5', 2.5, 0.78], [null, 1.5],
  ]);

  return {
    id: 'god_wars',
    name: 'Strength of Bandos',
    zone: 'God Wars Dungeon',
    unlockHint: 'Unlocked inside the frozen God Wars Dungeon beneath Ice Mountain',
    scope: 'f2p',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Heroic icy C-minor battle brass fanfare, highland war-pipes, fortress choir, and booming war drums.',
    channels: [
      { voice: 'brass', pan: -0.06, gain: 0.94, notes: hornLead },
      { voice: 'bagpipe', pan: 0.22, gain: 0.7, notes: bagpipeCall },
      { voice: 'choir', pan: 0, gain: 0.78, notes: choirNotes },
      { voice: 'strings', pan: -0.18, gain: 0.72, notes: stringNotes },
      { voice: 'bass', pan: -0.04, gain: 0.94, notes: bassNotes },
    ],
    percussion: { pan: 0, gain: 0.96, hits },
  };
}


