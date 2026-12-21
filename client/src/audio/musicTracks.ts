/**
 * 34 Original Retro 2007 Fantasy Baroque MIDI-SoundFont Zone Compositions ("Open OldRune").
 * Complete 100% Free-to-Play Gielinor Soundtrack (32 F2P unlockable tracks across every surface
 * region, dungeon & Runecrafting Altar + 2 legacy Members bonus tracks). Each track is 32–46s,
 * musically distinct in key/meter/timbre, and loops seamlessly with zero external audio files.
 */

import type { MelodicVoice, PercussionKind } from './synthUtils';
import {
  buildAdventure,
  buildArabian,
  buildBookOfSpells,
  buildCamdozaal,
  buildDuelArena,
  buildDwarfTheme,
  buildForever,
  buildGarden,
  buildGoblinVillage,
  buildGodWars,
  buildJungleIsland,
  buildKbdLair,
  buildLongWayHome,
  buildRuneEssence,
  buildScapeCave,
  buildStronghold,
  buildTzhaarFightCave,
  buildUnknownLand,
  buildVision,
  buildZanaris,
} from './musicTracksF2p';

export type MusicTrackScope = 'f2p' | 'bonus';

export type MusicTrackId =
  | 'scape_main'
  | 'newbie_melody'
  | 'harmony'
  | 'autumn_voyage'
  | 'yesteryear'
  | 'flute_salad'
  | 'al_kharid'
  | 'spooky'
  | 'medieval'
  | 'grand_exchange'
  | 'barbarianism'
  | 'sea_shanty'
  | 'swamp_song'
  | 'battle_fanfare'
  | 'fanfare'
  | 'camelot'
  | 'morytania'
  | 'wilderness_dread'
  | 'book_of_spells'
  | 'vision'
  | 'garden'
  | 'adventure'
  | 'forever'
  | 'long_way_home'
  | 'jungle_island'
  | 'scape_cave'
  | 'duel_arena'
  | 'stronghold'
  | 'rune_essence'
  | 'unknown_land'
  | 'dwarf_theme'
  | 'goblin_village'
  | 'arabian'
  | 'camdozaal'
  | 'zanaris'
  | 'kbd_lair'
  | 'tzhaar_fight_cave'
  | 'god_wars';

export interface MusicTrackMeta {
  id: MusicTrackId;
  name: string;
  zone: string;
  unlockHint: string;
  scope?: MusicTrackScope;
  bpm: number;
  durationSec: number;
  description: string;
}

export interface NoteEvent {
  /** Start offset in beats (0 .. totalBeats) */
  beat: number;
  /** Duration in beats */
  dur: number;
  /** Pitch string ('C4', 'F#5', 'Bb3') or MIDI note number */
  note: string | number;
  /** Normalized velocity (0..1) */
  vel?: number;
}

export interface PercussionEvent {
  beat: number;
  kind: PercussionKind;
  vel?: number;
  /** Optional tuned note for timpani / war_drum / triangle_bell */
  note?: string | number;
}

export interface MelodicTrackChannel {
  voice: MelodicVoice;
  pan: number;
  gain: number;
  notes: readonly NoteEvent[];
}

export interface PercussionTrackChannel {
  pan: number;
  gain: number;
  hits: readonly PercussionEvent[];
}

export interface MusicTrackData extends MusicTrackMeta {
  beatsPerBar: number;
  totalBeats: number;
  channels: readonly MelodicTrackChannel[];
  percussion?: PercussionTrackChannel;
}

// ---------------------------------------------------------------------------
// Composition helpers (mathematically exact beat grids & baroque voicings)
// ---------------------------------------------------------------------------

/** Build a sequential melody from [note | null, durationBeats, velocity?] tuples. */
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

/** Generate a broken-chord baroque arpeggio pattern across a beat span. */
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

/** Generate sustained chord notes (strings pad, pipe organ, or gothic choir). */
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

/** Generate driving staccato rhythmic 8th-note chord pulses (combat ostinato). */
function ostinatoBar(
  startBeat: number,
  lowNote: string,
  highNotes: readonly string[],
  vel = 0.68,
): NoteEvent[] {
  const out: NoteEvent[] = [];
  const accents = [1.0, 0.62, 0.78, 0.62, 0.92, 0.65, 0.84, 0.72];
  for (let i = 0; i < 8; i++) {
    const beat = startBeat + i * 0.5;
    const v = vel * accents[i];
    if (i % 2 === 0) {
      out.push({ beat, dur: 0.34, note: lowNote, vel: v });
    }
    const top = highNotes[i % highNotes.length];
    out.push({ beat, dur: 0.3, note: top, vel: v * 0.92 });
  }
  return out;
}

/** Bouncy oom-pah / shanty chord stab on offbeats (accordion & lute accompaniment). */
function shantyChords(
  startBeat: number,
  chord: readonly string[],
  vel = 0.58,
): NoteEvent[] {
  const out: NoteEvent[] = [];
  for (const offset of [0.5, 1.5, 2.5, 3.5]) {
    for (const note of chord) {
      out.push({ beat: startBeat + offset, dur: 0.32, note, vel });
    }
  }
  return out;
}

function durationFromBeats(totalBeats: number, bpm: number): number {
  return Number(((totalBeats * 60) / bpm).toFixed(2));
}

// ===========================================================================
// 1. SCAPE MAIN ("Gielinor Main") — Heroic D-major medieval login anthem
// ===========================================================================
function buildScapeMain(): MusicTrackData {
  const bpm = 104;
  const beatsPerBar = 4;
  const totalBeats = 64; // 16 bars (~36.92s)

  const harpNotes: NoteEvent[] = [
    // Section A: D -> A/C# -> Bm -> F#m -> G -> D/F# -> Em7 -> A7
    ...arpeggio(0, 4, ['D3', 'A3', 'D4', 'F#4'], 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.72),
    ...arpeggio(4, 4, ['C#3', 'A3', 'C#4', 'E4'], 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.68),
    ...arpeggio(8, 4, ['B2', 'F#3', 'B3', 'D4'], 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.7),
    ...arpeggio(12, 4, ['F#3', 'A3', 'C#4', 'F#4'], 0.5, [0, 1, 2, 3, 2, 1, 2, 1], 0.66),
    ...arpeggio(16, 4, ['G3', 'B3', 'D4', 'G4'], 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.74),
    ...arpeggio(20, 4, ['F#3', 'A3', 'D4', 'F#4'], 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.7),
    ...arpeggio(24, 4, ['E3', 'B3', 'D4', 'G4'], 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.7),
    ...arpeggio(28, 4, ['A2', 'E3', 'A3', 'C#4'], 0.5, [0, 1, 2, 3, 2, 3, 1, 2], 0.74),

    // Section B: Bm -> G -> D -> A -> C (Mixolydian!) -> G -> D/A + A7 -> D
    ...arpeggio(32, 4, ['B2', 'F#3', 'B3', 'D4'], 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.74),
    ...arpeggio(36, 4, ['G3', 'B3', 'D4', 'G4'], 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.74),
    ...arpeggio(40, 4, ['D3', 'A3', 'D4', 'F#4'], 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.76),
    ...arpeggio(44, 4, ['A2', 'E3', 'A3', 'C#4'], 0.5, [0, 1, 2, 3, 2, 1, 2, 1], 0.72),
    ...arpeggio(48, 4, ['C3', 'G3', 'C4', 'E4'], 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.78),
    ...arpeggio(52, 4, ['G3', 'B3', 'D4', 'G4'], 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.74),
    ...arpeggio(56, 2, ['A2', 'D3', 'F#3', 'D4'], 0.5, [0, 1, 2, 3], 0.76),
    ...arpeggio(58, 2, ['A2', 'E3', 'A3', 'C#4'], 0.5, [0, 1, 2, 3], 0.78),
    ...arpeggio(60, 4, ['D3', 'A3', 'D4', 'F#4'], 0.5, [0, 1, 2, 3, 2, 1, 0, 2], 0.76),
  ];

  // Regal heroic brass horn melody
  const brassNotes: NoteEvent[] = melody(0, [
    // Section A
    ['D4', 0.5, 0.85], ['F#4', 0.5, 0.88], ['A4', 1.5, 0.94], ['D5', 0.5, 0.96], ['A4', 1.0, 0.88],
    ['C#5', 1.5, 0.9], ['B4', 0.5, 0.84], ['A4', 1.5, 0.86], ['E4', 0.5, 0.8],
    ['B4', 1.5, 0.9], ['D5', 0.5, 0.92], ['F#5', 1.5, 0.96], ['E5', 0.5, 0.88],
    ['C#5', 2.0, 0.9], ['A4', 1.5, 0.84], [null, 0.5],
    ['B4', 1.0, 0.88], ['D5', 1.0, 0.92], ['G5', 1.5, 0.96], ['F#5', 0.5, 0.9],
    ['F#5', 1.0, 0.92], ['E5', 0.5, 0.86], ['D5', 0.5, 0.88], ['A4', 1.5, 0.86], ['D5', 0.5, 0.88],
    ['E5', 1.0, 0.9], ['G5', 0.5, 0.92], ['F#5', 0.5, 0.88], ['E5', 1.0, 0.88], ['D5', 1.0, 0.86],
    ['C#5', 1.5, 0.9], ['D5', 0.5, 0.88], ['E5', 1.5, 0.94], [null, 0.5],

    // Section B — Grand triumphant fanfare
    ['F#5', 1.5, 0.95], ['E5', 0.5, 0.9], ['D5', 1.0, 0.9], ['B4', 1.0, 0.86],
    ['D5', 1.5, 0.92], ['B4', 0.5, 0.86], ['G4', 1.0, 0.84], ['B4', 1.0, 0.86],
    ['A4', 1.0, 0.88], ['D5', 1.0, 0.92], ['F#5', 1.5, 0.96], ['E5', 0.5, 0.9],
    ['E5', 2.0, 0.92], ['C#5', 1.5, 0.88], [null, 0.5],
    ['G5', 1.5, 0.98], ['E5', 0.5, 0.92], ['C5', 1.0, 0.9], ['E5', 1.0, 0.92],
    ['D5', 1.5, 0.94], ['B4', 0.5, 0.88], ['G4', 1.0, 0.86], ['B4', 1.0, 0.88],
    ['A4', 1.0, 0.9], ['D5', 1.0, 0.94], ['C#5', 1.0, 0.92], ['E5', 1.0, 0.96],
    ['D5', 2.5, 0.98], ['A4', 0.5, 0.86], ['F#4', 0.5, 0.84], ['A4', 0.5, 0.88],
  ]);

  // Bright silver flute soaring counter-melody
  const fluteNotes: NoteEvent[] = [
    ...melody(16, [
      ['D5', 1.0, 0.68], ['G5', 1.0, 0.72], ['B5', 1.5, 0.74], ['A5', 0.5, 0.68],
      ['A5', 1.0, 0.72], ['G5', 0.5, 0.66], ['F#5', 0.5, 0.68], ['D5', 2.0, 0.66],
      ['G5', 1.0, 0.7], ['B5', 1.0, 0.74], ['G5', 1.0, 0.68], ['F#5', 1.0, 0.68],
      ['E5', 1.5, 0.7], ['F#5', 0.5, 0.7], ['G5', 1.0, 0.72], ['A5', 1.0, 0.74],
    ]),
    ...melody(48, [
      ['C5', 0.5, 0.66], ['E5', 0.5, 0.7], ['G5', 1.0, 0.74], ['C6', 1.0, 0.76], ['G5', 1.0, 0.7],
      ['B5', 1.5, 0.74], ['G5', 0.5, 0.7], ['D5', 2.0, 0.68],
      ['F#5', 1.0, 0.72], ['A5', 1.0, 0.76], ['E5', 1.0, 0.72], ['A5', 1.0, 0.78],
      ['F#5', 2.5, 0.78], [null, 1.5],
    ]),
  ];

  // Majestic orchestral string pad
  const stringNotes: NoteEvent[] = [
    ...padChord(0, 4, ['D3', 'F#3', 'A3'], 0.52),
    ...padChord(4, 4, ['C#3', 'E3', 'A3'], 0.48),
    ...padChord(8, 4, ['B2', 'D3', 'F#3'], 0.52),
    ...padChord(12, 4, ['C#3', 'F#3', 'A3'], 0.48),
    ...padChord(16, 4, ['D3', 'G3', 'B3'], 0.54),
    ...padChord(20, 4, ['D3', 'F#3', 'A3'], 0.52),
    ...padChord(24, 4, ['E3', 'G3', 'B3'], 0.52),
    ...padChord(28, 4, ['E3', 'A3', 'C#4'], 0.54),
    ...padChord(32, 4, ['D3', 'F#3', 'B3'], 0.58),
    ...padChord(36, 4, ['D3', 'G3', 'B3'], 0.58),
    ...padChord(40, 4, ['D3', 'F#3', 'A3'], 0.6),
    ...padChord(44, 4, ['E3', 'A3', 'C#4'], 0.56),
    ...padChord(48, 4, ['E3', 'G3', 'C4'], 0.62),
    ...padChord(52, 4, ['D3', 'G3', 'B3'], 0.58),
    ...padChord(56, 2, ['D3', 'F#3', 'A3'], 0.6),
    ...padChord(58, 2, ['E3', 'A3', 'C#4'], 0.62),
    ...padChord(60, 4, ['D3', 'F#3', 'A3', 'D4'], 0.64),
  ];

  const chimeNotes: NoteEvent[] = [
    { beat: 0, dur: 2.0, note: 'D5', vel: 0.7 },
    { beat: 16, dur: 2.0, note: 'G5', vel: 0.66 },
    { beat: 32, dur: 2.0, note: 'F#5', vel: 0.7 },
    { beat: 48, dur: 2.0, note: 'G5', vel: 0.74 },
    { beat: 60, dur: 3.0, note: 'D5', vel: 0.8 },
    { beat: 60.25, dur: 2.75, note: 'A5', vel: 0.66 },
  ];

  const bassNotes: NoteEvent[] = melody(0, [
    ['D2', 2.0, 0.8], ['A2', 2.0, 0.72],
    ['C#2', 2.0, 0.78], ['A2', 2.0, 0.7],
    ['B1', 2.0, 0.8], ['F#2', 2.0, 0.72],
    ['F#2', 2.0, 0.76], ['C#2', 2.0, 0.7],
    ['G2', 2.0, 0.82], ['D2', 2.0, 0.74],
    ['F#2', 2.0, 0.78], ['D2', 2.0, 0.72],
    ['E2', 2.0, 0.8], ['B2', 2.0, 0.72],
    ['A1', 2.0, 0.82], ['E2', 1.0, 0.74], ['A2', 1.0, 0.76],

    ['B1', 2.0, 0.82], ['F#2', 2.0, 0.74],
    ['G2', 2.0, 0.82], ['D2', 2.0, 0.74],
    ['D2', 2.0, 0.84], ['A2', 2.0, 0.76],
    ['A1', 2.0, 0.82], ['E2', 2.0, 0.74],
    ['C2', 2.0, 0.86], ['G2', 2.0, 0.78],
    ['G2', 2.0, 0.84], ['D2', 2.0, 0.76],
    ['A1', 2.0, 0.84], ['A1', 2.0, 0.86],
    ['D2', 3.0, 0.9], ['A1', 1.0, 0.76],
  ]);

  const timpaniPitches = [
    'D2', 'A1', 'B1', 'F#1', 'G1', 'D2', 'E2', 'A1',
    'B1', 'G1', 'D2', 'A1', 'C2', 'G1', 'A1', 'D2',
  ];
  const hits: PercussionEvent[] = [];
  for (let bar = 0; bar < 16; bar++) {
    const b = bar * 4;
    hits.push({ beat: b + 0, kind: 'timpani', note: timpaniPitches[bar], vel: bar % 4 === 0 ? 0.84 : 0.68 });
    hits.push({ beat: b + 2, kind: 'frame_low', vel: 0.56 });
    hits.push({ beat: b + 3, kind: 'snare', vel: 0.42 });
    if (bar >= 8) {
      hits.push({ beat: b + 1, kind: 'tambourine', vel: 0.44 });
      hits.push({ beat: b + 3, kind: 'tambourine', vel: 0.48 });
    }
    if (bar === 7 || bar === 14) {
      hits.push({ beat: b + 2.5, kind: 'timpani', note: 'A1', vel: 0.62 });
      hits.push({ beat: b + 3.0, kind: 'timpani', note: 'A1', vel: 0.74 });
      hits.push({ beat: b + 3.5, kind: 'timpani', note: 'A1', vel: 0.86 });
      hits.push({ beat: b + 3.75, kind: 'snare', vel: 0.62 });
    }
    if (bar === 15) {
      hits.push({ beat: b + 0, kind: 'timpani', note: 'D2', vel: 0.92 });
      hits.push({ beat: b + 0, kind: 'tambourine', vel: 0.62 });
    }
  }

  return {
    id: 'scape_main',
    name: 'Gielinor Main',
    zone: 'login',
    unlockHint: 'Unlocked by default (Login Screen)',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Heroic D-major medieval brass horn, orchestral strings, harp, and timpani login theme.',
    channels: [
      { voice: 'brass', pan: 0.04, gain: 0.92, notes: brassNotes },
      { voice: 'harp', pan: -0.26, gain: 0.88, notes: harpNotes },
      { voice: 'flute', pan: 0.24, gain: 0.74, notes: fluteNotes },
      { voice: 'strings', pan: 0, gain: 0.84, notes: stringNotes },
      { voice: 'chime', pan: 0.16, gain: 0.76, notes: chimeNotes },
      { voice: 'bass', pan: -0.05, gain: 0.86, notes: bassNotes },
    ],
    percussion: { pan: 0, gain: 0.78, hits },
  };
}

// ===========================================================================
// 2. NEWBIE MELODY ("Island Beginnings") — Gentle nostalgic G-major Tutorial Island
// ===========================================================================
function buildNewbieMelody(): MusicTrackData {
  const bpm = 98;
  const beatsPerBar = 4;
  const totalBeats = 64; // 16 bars (~39.18s)

  const progression: ReadonlyArray<readonly [string, readonly string[]]> = [
    // Section A (Bars 0-7): G -> D/F# -> Em -> Bm -> C -> G/B -> Am7 -> D7
    ['G2', ['G3', 'B3', 'D4', 'G4']],
    ['F#2', ['D3', 'A3', 'D4', 'F#4']],
    ['E2', ['E3', 'G3', 'B3', 'E4']],
    ['B2', ['B3', 'D4', 'F#4', 'B4']],
    ['C3', ['C3', 'G3', 'C4', 'E4']],
    ['B2', ['G3', 'B3', 'D4', 'G4']],
    ['A2', ['A3', 'C4', 'E4', 'G4']],
    ['D2', ['D3', 'A3', 'C4', 'F#4']],

    // Section B (Bars 8-15 — warm nostalgic reflection): Em -> C -> G -> D -> C -> G/B -> Am7 -> D7
    ['E2', ['E3', 'G3', 'B3', 'E4']],
    ['C3', ['C3', 'G3', 'C4', 'E4']],
    ['G2', ['G3', 'B3', 'D4', 'G4']],
    ['D2', ['D3', 'A3', 'D4', 'F#4']],
    ['C3', ['C3', 'G3', 'C4', 'E4']],
    ['B2', ['G3', 'B3', 'D4', 'G4']],
    ['A2', ['A3', 'C4', 'E4', 'G4']],
    ['D2', ['D3', 'A3', 'C4', 'F#4']],
  ];

  const harpNotes: NoteEvent[] = [];
  const luteNotes: NoteEvent[] = [];
  const pizzNotes: NoteEvent[] = [];
  const stringNotes: NoteEvent[] = [];
  const bassNotes: NoteEvent[] = [];
  const hits: PercussionEvent[] = [];

  progression.forEach(([root, chord], bar) => {
    const b = bar * 4;
    // Sparkling serene Celtic harp broken chords
    harpNotes.push(...arpeggio(b, 4, chord, 0.5, [0, 1, 2, 3, 2, 1, 2, 3], 0.68));

    // Gentle acoustic lute chord strums on beats 0 and 2
    luteNotes.push(
      { beat: b + 0, dur: 1.5, note: chord[0], vel: 0.54 },
      { beat: b + 0.25, dur: 1.25, note: chord[2], vel: 0.48 },
      { beat: b + 2.0, dur: 1.4, note: chord[1], vel: 0.52 },
      { beat: b + 3.0, dur: 0.9, note: chord[3], vel: 0.46 },
    );

    // Soft playful pizzicato plucking from Bar 4 onward
    if (bar >= 4) {
      pizzNotes.push(
        { beat: b + 0, dur: 0.4, note: chord[0], vel: 0.48 },
        { beat: b + 1.5, dur: 0.35, note: chord[2], vel: 0.42 },
        { beat: b + 2.0, dur: 0.4, note: chord[1], vel: 0.46 },
        { beat: b + 3.5, dur: 0.35, note: chord[3], vel: 0.4 },
      );
    }

    // Warm sunlit horizon strings in Section B
    if (bar >= 8) {
      stringNotes.push(...padChord(b, 4, [chord[0], chord[1], chord[2]], 0.42));
    }

    bassNotes.push({ beat: b, dur: 2.0, note: root, vel: 0.7 });
    bassNotes.push({ beat: b + 2, dur: 1.8, note: chord[0], vel: 0.56 });

    if (bar >= 8) {
      hits.push({ beat: b + 0, kind: 'frame_low', vel: 0.38 });
      hits.push({ beat: b + 2, kind: 'shaker', vel: 0.3 });
      if (bar % 2 === 0) {
        hits.push({ beat: b + 3, kind: 'triangle_bell', note: 'G6', vel: 0.32 });
      }
    }
  });

  // Iconic warm, nostalgic Tutorial Island wooden recorder / flute theme
  const fluteNotes: NoteEvent[] = melody(0, [
    // Section A (Bars 0-7)
    ['D5', 1.0, 0.82], ['G5', 1.5, 0.88], ['F#5', 0.5, 0.82], ['D5', 1.0, 0.78],
    ['A4', 1.5, 0.78], ['B4', 0.5, 0.8], ['C5', 1.0, 0.82], ['A4', 1.0, 0.76],
    ['B4', 1.5, 0.82], ['E5', 0.5, 0.86], ['D5', 1.0, 0.82], ['B4', 1.0, 0.76],
    ['A4', 2.0, 0.8], ['F#4', 1.5, 0.74], [null, 0.5],
    ['G4', 1.0, 0.78], ['C5', 1.0, 0.84], ['E5', 1.5, 0.88], ['D5', 0.5, 0.82],
    ['B4', 1.5, 0.82], ['D5', 0.5, 0.84], ['G4', 1.5, 0.78], ['B4', 0.5, 0.8],
    ['C5', 1.0, 0.84], ['B4', 0.5, 0.8], ['A4', 0.5, 0.78], ['G4', 1.0, 0.78], ['A4', 1.0, 0.8],
    ['A4', 2.0, 0.82], ['D5', 1.0, 0.84], [null, 1.0],

    // Section B (Bars 8-15 — gentle island sunset breeze)
    ['E5', 1.5, 0.86], ['D5', 0.5, 0.82], ['B4', 1.0, 0.8], ['G4', 1.0, 0.76],
    ['C5', 1.5, 0.84], ['E5', 0.5, 0.88], ['G5', 1.5, 0.9], ['E5', 0.5, 0.84],
    ['D5', 1.5, 0.86], ['B4', 0.5, 0.8], ['G4', 1.5, 0.78], ['B4', 0.5, 0.8],
    ['A4', 2.0, 0.82], ['F#4', 1.5, 0.76], [null, 0.5],
    ['G4', 1.0, 0.8], ['C5', 1.0, 0.84], ['E5', 1.0, 0.88], ['G5', 1.0, 0.9],
    ['F#5', 1.0, 0.86], ['E5', 0.5, 0.82], ['D5', 0.5, 0.84], ['B4', 1.5, 0.82], ['G4', 0.5, 0.78],
    ['A4', 1.0, 0.82], ['C5', 1.0, 0.86], ['E5', 1.0, 0.88], ['C5', 1.0, 0.82],
    ['D5', 1.5, 0.84], ['B4', 0.5, 0.8], ['A4', 1.5, 0.8], ['B4', 0.5, 0.82],
  ]);

  return {
    id: 'newbie_melody',
    name: 'Island Beginnings',
    zone: 'tutorial_island',
    unlockHint: 'Unlocked on Tutorial Island',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Gentle nostalgic G-major harp, wooden recorder, and acoustic lute theme for Tutorial Island.',
    channels: [
      { voice: 'harp', pan: -0.24, gain: 0.9, notes: harpNotes },
      { voice: 'flute', pan: 0.12, gain: 0.96, notes: fluteNotes },
      { voice: 'lute', pan: 0.28, gain: 0.76, notes: luteNotes },
      { voice: 'pizzicato', pan: -0.14, gain: 0.68, notes: pizzNotes },
      { voice: 'strings', pan: 0, gain: 0.68, notes: stringNotes },
      { voice: 'bass', pan: -0.04, gain: 0.8, notes: bassNotes },
    ],
    percussion: { pan: 0.08, gain: 0.44, hits },
  };
}

// ===========================================================================
// 3. HARMONY ("Lumbridge Courtyard") — Iconic peaceful pastoral harp & flute
// ===========================================================================
function buildHarmony(): MusicTrackData {
  const bpm = 102;
  const beatsPerBar = 4;
  const totalBeats = 64; // 16 bars (~37.65s)

  const harpNotes: NoteEvent[] = [
    // Section A: C -> G/B -> Am -> Em -> F -> C/E -> Dm7 -> G7
    ...arpeggio(0, 4, ['C3', 'G3', 'C4', 'E4'], 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.7),
    ...arpeggio(4, 4, ['B2', 'G3', 'B3', 'D4'], 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.68),
    ...arpeggio(8, 4, ['A2', 'E3', 'A3', 'C4'], 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.68),
    ...arpeggio(12, 4, ['E3', 'G3', 'B3', 'E4'], 0.5, [0, 1, 2, 3, 2, 1, 2, 1], 0.64),
    ...arpeggio(16, 4, ['F3', 'A3', 'C4', 'F4'], 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.72),
    ...arpeggio(20, 4, ['E3', 'G3', 'C4', 'E4'], 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.7),
    ...arpeggio(24, 4, ['D3', 'A3', 'C4', 'F4'], 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.7),
    ...arpeggio(28, 4, ['G2', 'D3', 'G3', 'B3'], 0.5, [0, 1, 2, 3, 2, 1, 2, 3], 0.72),

    // Section B: Am -> Em -> F -> C -> Dm -> Am/E7 -> F/Dm7 -> G7
    ...arpeggio(32, 4, ['A2', 'E3', 'A3', 'C4'], 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.72),
    ...arpeggio(36, 4, ['E3', 'G3', 'B3', 'E4'], 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.68),
    ...arpeggio(40, 4, ['F3', 'A3', 'C4', 'F4'], 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.72),
    ...arpeggio(44, 4, ['C3', 'G3', 'C4', 'E4'], 0.5, [0, 1, 2, 3, 2, 1, 2, 1], 0.68),
    ...arpeggio(48, 4, ['D3', 'A3', 'D4', 'F4'], 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.72),
    ...arpeggio(52, 2, ['A2', 'E3', 'A3', 'C4'], 0.5, [0, 1, 2, 3], 0.7),
    ...arpeggio(54, 2, ['G#2', 'E3', 'B3', 'E4'], 0.5, [0, 1, 2, 3], 0.74),
    ...arpeggio(56, 2, ['F3', 'A3', 'C4', 'F4'], 0.5, [0, 1, 2, 3], 0.72),
    ...arpeggio(58, 2, ['D3', 'A3', 'C4', 'F4'], 0.5, [0, 1, 2, 3], 0.7),
    ...arpeggio(60, 4, ['G2', 'D3', 'G3', 'B3'], 0.5, [0, 1, 2, 3, 2, 3, 1, 2], 0.72),
  ];

  // Expressive pastoral medieval flute melody
  const fluteNotes: NoteEvent[] = melody(0, [
    // Section A
    ['E5', 1.5, 0.84], ['G5', 0.5, 0.88], ['C5', 1.0, 0.8], ['D5', 0.5, 0.76], ['E5', 0.5, 0.82],
    ['D5', 1.5, 0.84], ['B4', 0.5, 0.76], ['G4', 1.0, 0.74], ['A4', 0.5, 0.75], ['B4', 0.5, 0.8],
    ['C5', 1.5, 0.84], ['E5', 0.5, 0.86], ['A4', 1.0, 0.78], ['B4', 0.5, 0.76], ['C5', 0.5, 0.8],
    ['B4', 2.0, 0.8], ['G4', 1.0, 0.72], [null, 0.5], ['G4', 0.5, 0.74],
    ['A4', 1.0, 0.8], ['C5', 1.0, 0.84], ['F5', 1.5, 0.9], ['E5', 0.5, 0.84],
    ['E5', 1.0, 0.84], ['D5', 0.5, 0.78], ['C5', 0.5, 0.8], ['G4', 1.5, 0.76], ['C5', 0.5, 0.8],
    ['D5', 1.0, 0.84], ['F5', 0.5, 0.86], ['E5', 0.5, 0.82], ['D5', 1.0, 0.8], ['C5', 1.0, 0.78],
    ['B4', 1.5, 0.82], ['C5', 0.5, 0.8], ['D5', 1.5, 0.84], [null, 0.5],

    // Section B
    ['E5', 1.5, 0.86], ['D5', 0.5, 0.82], ['C5', 1.0, 0.8], ['B4', 0.5, 0.76], ['A4', 0.5, 0.78],
    ['B4', 1.5, 0.82], ['G4', 0.5, 0.76], ['E5', 1.5, 0.86], ['D5', 0.5, 0.82],
    ['C5', 1.0, 0.82], ['A4', 1.0, 0.78], ['F5', 1.0, 0.88], ['E5', 0.5, 0.84], ['D5', 0.5, 0.8],
    ['E5', 2.0, 0.86], ['C5', 1.0, 0.78], ['G4', 1.0, 0.74],
    ['A4', 1.0, 0.8], ['D5', 1.0, 0.84], ['F5', 1.5, 0.9], ['E5', 0.5, 0.84],
    ['C5', 1.0, 0.82], ['A4', 1.0, 0.78], ['B4', 1.0, 0.82], ['G#4', 0.5, 0.78], ['B4', 0.5, 0.82],
    ['C5', 1.0, 0.84], ['A4', 1.0, 0.8], ['D5', 1.0, 0.84], ['C5', 0.5, 0.8], ['B4', 0.5, 0.78],
    ['D5', 1.5, 0.84], ['B4', 0.5, 0.78], ['G4', 1.0, 0.76], ['B4', 0.5, 0.78], ['D5', 0.5, 0.82],
  ]);

  const harpsichordNotes: NoteEvent[] = [
    ...melody(16, [
      ['C5', 0.5, 0.55], ['A4', 0.5, 0.5], ['F4', 1.0, 0.5], ['A4', 0.5, 0.52], ['C5', 0.5, 0.55], ['A4', 1.0, 0.5],
      ['G4', 0.5, 0.52], ['C5', 0.5, 0.55], ['E4', 1.0, 0.5], ['G4', 0.5, 0.52], ['E4', 0.5, 0.48], ['G4', 1.0, 0.52],
      ['F4', 0.5, 0.52], ['A4', 0.5, 0.55], ['D4', 1.0, 0.5], ['F4', 0.5, 0.52], ['A4', 0.5, 0.55], ['F4', 1.0, 0.5],
      ['G4', 0.5, 0.54], ['B4', 0.5, 0.56], ['D5', 0.5, 0.58], ['B4', 0.5, 0.52], ['G4', 1.0, 0.52], ['B4', 0.5, 0.5], ['D5', 0.5, 0.52],
    ]),
    ...melody(48, [
      ['F4', 0.5, 0.54], ['A4', 0.5, 0.56], ['D5', 1.0, 0.55], ['A4', 0.5, 0.52], ['F4', 0.5, 0.5], ['A4', 1.0, 0.52],
      ['E4', 0.5, 0.52], ['A4', 0.5, 0.54], ['C5', 1.0, 0.54], ['E4', 0.5, 0.52], ['G#4', 0.5, 0.56], ['B4', 1.0, 0.56],
      ['A4', 0.5, 0.54], ['C5', 0.5, 0.56], ['F4', 1.0, 0.52], ['F4', 0.5, 0.52], ['A4', 0.5, 0.54], ['D5', 1.0, 0.54],
      ['B4', 0.5, 0.55], ['G4', 0.5, 0.52], ['D4', 0.5, 0.5], ['G4', 0.5, 0.52], ['B4', 1.0, 0.54], ['G4', 1.0, 0.5],
    ]),
  ];

  const stringNotes: NoteEvent[] = [
    ...padChord(16, 4, ['F3', 'A3', 'C4'], 0.42),
    ...padChord(20, 4, ['E3', 'G3', 'C4'], 0.42),
    ...padChord(24, 4, ['D3', 'F3', 'A3'], 0.44),
    ...padChord(28, 4, ['D3', 'G3', 'B3'], 0.44),
    ...padChord(32, 4, ['E3', 'A3', 'C4'], 0.5),
    ...padChord(36, 4, ['E3', 'G3', 'B3'], 0.48),
    ...padChord(40, 4, ['F3', 'A3', 'C4'], 0.5),
    ...padChord(44, 4, ['E3', 'G3', 'C4'], 0.48),
    ...padChord(48, 4, ['D3', 'F3', 'A3'], 0.52),
    ...padChord(52, 2, ['E3', 'A3', 'C4'], 0.48),
    ...padChord(54, 2, ['E3', 'G#3', 'B3'], 0.5),
    ...padChord(56, 2, ['F3', 'A3', 'C4'], 0.5),
    ...padChord(58, 2, ['D3', 'F3', 'A3'], 0.48),
    ...padChord(60, 4, ['D3', 'G3', 'B3'], 0.5),
  ];

  const bassNotes: NoteEvent[] = melody(0, [
    ['C3', 2.0, 0.72], ['G2', 2.0, 0.65],
    ['B2', 2.0, 0.72], ['G2', 2.0, 0.64],
    ['A2', 2.0, 0.72], ['E2', 2.0, 0.65],
    ['E2', 2.0, 0.7], ['G2', 1.0, 0.64], ['E2', 1.0, 0.62],
    ['F2', 2.0, 0.74], ['C3', 2.0, 0.66],
    ['E2', 2.0, 0.72], ['G2', 2.0, 0.64],
    ['D2', 2.0, 0.72], ['A2', 2.0, 0.66],
    ['G2', 2.0, 0.74], ['D2', 1.0, 0.66], ['G2', 1.0, 0.68],

    ['A2', 2.0, 0.74], ['E2', 2.0, 0.66],
    ['E2', 2.0, 0.72], ['B2', 2.0, 0.66],
    ['F2', 2.0, 0.74], ['C3', 2.0, 0.66],
    ['C3', 2.0, 0.72], ['G2', 2.0, 0.64],
    ['D2', 2.0, 0.74], ['A2', 2.0, 0.66],
    ['A2', 2.0, 0.72], ['G#2', 2.0, 0.72],
    ['F2', 2.0, 0.74], ['D2', 2.0, 0.72],
    ['G2', 2.0, 0.75], ['D2', 1.0, 0.68], ['G2', 1.0, 0.7],
  ]);

  const hits: PercussionEvent[] = [];
  for (let bar = 4; bar < 16; bar++) {
    const b = bar * 4;
    const isB = bar >= 8;
    hits.push({ beat: b + 0, kind: 'frame_low', vel: isB ? 0.54 : 0.42 });
    hits.push({ beat: b + 2, kind: 'frame_high', vel: isB ? 0.42 : 0.32 });
    if (isB) {
      hits.push({ beat: b + 1, kind: 'shaker', vel: 0.34 });
      hits.push({ beat: b + 3, kind: 'shaker', vel: 0.34 });
      if (bar % 2 === 1) {
        hits.push({ beat: b + 3.5, kind: 'frame_high', vel: 0.3 });
      }
    }
  }

  return {
    id: 'harmony',
    name: 'Lumbridge Courtyard',
    zone: 'lumbridge',
    unlockHint: 'Unlocked in Lumbridge Courtyard & Castle',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Iconic peaceful C-major pastoral harp, flute, and baroque harpsichord theme for Lumbridge.',
    channels: [
      { voice: 'harp', pan: -0.24, gain: 0.92, notes: harpNotes },
      { voice: 'flute', pan: 0.14, gain: 0.96, notes: fluteNotes },
      { voice: 'harpsichord', pan: 0.28, gain: 0.56, notes: harpsichordNotes },
      { voice: 'strings', pan: 0, gain: 0.74, notes: stringNotes },
      { voice: 'bass', pan: -0.06, gain: 0.84, notes: bassNotes },
    ],
    percussion: { pan: 0.08, gain: 0.48, hits },
  };
}

// ===========================================================================
// 4. AUTUMN VOYAGE ("Autumn Road") — Cheerful wandering F-major lute & flute
// ===========================================================================
function buildAutumnVoyage(): MusicTrackData {
  const bpm = 112;
  const beatsPerBar = 4;
  const totalBeats = 64; // 16 bars (~34.29s)

  const chords: ReadonlyArray<readonly [string, string, readonly string[]]> = [
    // Section A: F -> C/E -> Dm -> Am -> Bb -> F/A -> Gm7 -> C7
    ['F2', 'C3', ['F3', 'A3', 'C4', 'F4']],
    ['E2', 'C3', ['E3', 'G3', 'C4', 'E4']],
    ['D2', 'A2', ['D3', 'F3', 'A3', 'D4']],
    ['A1', 'E2', ['E3', 'A3', 'C4', 'E4']],
    ['Bb1', 'F2', ['D3', 'F3', 'Bb3', 'D4']],
    ['A1', 'F2', ['C3', 'F3', 'A3', 'C4']],
    ['G2', 'D3', ['G3', 'Bb3', 'D4', 'F4']],
    ['C2', 'G2', ['E3', 'G3', 'Bb3', 'C4']],

    // Section B (Wandering minstrel chorus): Dm -> Bb -> F -> C -> Bb -> F/A -> Gm7 -> C7
    ['D2', 'A2', ['D3', 'F3', 'A3', 'D4']],
    ['Bb1', 'F2', ['D3', 'F3', 'Bb3', 'D4']],
    ['F2', 'C3', ['F3', 'A3', 'C4', 'F4']],
    ['C2', 'G2', ['E3', 'G3', 'C4', 'E4']],
    ['Bb1', 'F2', ['D3', 'F3', 'Bb3', 'D4']],
    ['A1', 'F2', ['C3', 'F3', 'A3', 'C4']],
    ['G2', 'D3', ['G3', 'Bb3', 'D4', 'F4']],
    ['C2', 'G2', ['E3', 'G3', 'Bb3', 'C4']],
  ];

  const luteNotes: NoteEvent[] = [];
  const pizzNotes: NoteEvent[] = [];
  const bassNotes: NoteEvent[] = [];
  const hits: PercussionEvent[] = [];

  chords.forEach(([b1, b2, chord], bar) => {
    const s = bar * 4;
    // Cheerful wandering minstrel lute strumming & picking
    luteNotes.push(...arpeggio(s, 4, chord, 0.5, [0, 2, 1, 3, 2, 3, 1, 2], 0.72));

    // Bouncy pizzicato walking accents
    pizzNotes.push(
      { beat: s + 0, dur: 0.4, note: chord[0], vel: 0.58 },
      { beat: s + 1, dur: 0.35, note: chord[2], vel: 0.5 },
      { beat: s + 2, dur: 0.4, note: chord[1], vel: 0.56 },
      { beat: s + 3, dur: 0.35, note: chord[3], vel: 0.52 },
    );

    bassNotes.push(
      { beat: s + 0, dur: 1.4, note: b1, vel: 0.76 },
      { beat: s + 1.5, dur: 0.45, note: b1, vel: 0.6 },
      { beat: s + 2, dur: 1.4, note: b2, vel: 0.7 },
      { beat: s + 3.5, dur: 0.45, note: b1, vel: 0.62 },
    );

    hits.push(
      { beat: s + 0, kind: 'frame_low', vel: 0.56 },
      { beat: s + 1, kind: 'shaker', vel: 0.36 },
      { beat: s + 2, kind: 'frame_high', vel: 0.46 },
      { beat: s + 3, kind: 'tambourine', vel: 0.44 },
    );
    if (bar >= 8) {
      hits.push({ beat: s + 1.5, kind: 'frame_low', vel: 0.4 });
      hits.push({ beat: s + 3.5, kind: 'shaker', vel: 0.34 });
    }
  });

  // Sunny, jaunty medieval flute road melody
  const fluteNotes: NoteEvent[] = melody(0, [
    // Section A
    ['C5', 0.5, 0.82], ['D5', 0.5, 0.84], ['F5', 1.0, 0.88], ['C5', 1.0, 0.82], ['A4', 1.0, 0.78],
    ['G4', 1.0, 0.8], ['C5', 0.5, 0.84], ['E5', 0.5, 0.88], ['D5', 1.0, 0.84], ['C5', 1.0, 0.8],
    ['D5', 1.5, 0.86], ['A4', 0.5, 0.8], ['F4', 1.0, 0.78], ['A4', 1.0, 0.8],
    ['C5', 1.5, 0.84], ['B4', 0.5, 0.8], ['A4', 1.5, 0.8], [null, 0.5],
    ['Bb4', 1.0, 0.84], ['D5', 0.5, 0.86], ['F5', 0.5, 0.9], ['E5', 1.0, 0.86], ['D5', 1.0, 0.82],
    ['C5', 1.0, 0.84], ['A4', 0.5, 0.8], ['F4', 0.5, 0.78], ['A4', 1.0, 0.82], ['C5', 1.0, 0.84],
    ['Bb4', 1.0, 0.84], ['G4', 0.5, 0.8], ['A4', 0.5, 0.82], ['Bb4', 1.0, 0.86], ['D5', 1.0, 0.88],
    ['C5', 2.0, 0.86], ['G4', 1.0, 0.78], ['A4', 0.5, 0.8], ['Bb4', 0.5, 0.82],

    // Section B — Cheerful autumn countryside chorus
    ['A4', 1.0, 0.84], ['D5', 1.0, 0.88], ['F5', 1.5, 0.92], ['E5', 0.5, 0.86],
    ['D5', 1.0, 0.86], ['Bb4', 0.5, 0.82], ['D5', 0.5, 0.86], ['F5', 1.5, 0.9], ['D5', 0.5, 0.84],
    ['C5', 1.5, 0.88], ['A4', 0.5, 0.82], ['F4', 1.0, 0.8], ['A4', 0.5, 0.82], ['C5', 0.5, 0.86],
    ['E5', 1.5, 0.9], ['D5', 0.5, 0.86], ['C5', 1.5, 0.86], [null, 0.5],
    ['D5', 1.0, 0.86], ['F5', 1.0, 0.9], ['Bb5', 1.0, 0.92], ['A5', 0.5, 0.88], ['G5', 0.5, 0.86],
    ['F5', 1.5, 0.9], ['C5', 0.5, 0.84], ['A4', 1.0, 0.82], ['C5', 1.0, 0.84],
    ['D5', 1.0, 0.86], ['Bb4', 0.5, 0.82], ['G4', 0.5, 0.8], ['A4', 1.0, 0.84], ['Bb4', 1.0, 0.86],
    ['C5', 1.5, 0.88], ['A4', 0.5, 0.84], ['G4', 1.5, 0.82], [null, 0.5],
  ]);

  // Warm baroque oboe/woodwind counter-harmony answering the flute!
  const oboeNotes: NoteEvent[] = [
    ...melody(16, [
      ['F4', 1.0, 0.64], ['Bb4', 1.0, 0.68], ['D5', 1.5, 0.7], ['Bb4', 0.5, 0.64],
      ['A4', 1.5, 0.66], ['F4', 0.5, 0.62], ['C4', 1.0, 0.6], ['F4', 1.0, 0.64],
      ['G4', 1.0, 0.64], ['Bb4', 1.0, 0.68], ['G4', 1.0, 0.64], ['F4', 1.0, 0.62],
      ['E4', 1.5, 0.66], ['G4', 0.5, 0.66], ['C5', 1.5, 0.7], [null, 0.5],
    ]),
    ...melody(32, [
      ['F4', 1.0, 0.66], ['A4', 1.0, 0.7], ['D5', 1.5, 0.72], ['C5', 0.5, 0.68],
      ['Bb4', 1.5, 0.68], ['F4', 0.5, 0.64], ['D5', 1.5, 0.72], ['Bb4', 0.5, 0.66],
      ['A4', 1.5, 0.68], ['F4', 0.5, 0.64], ['C4', 1.0, 0.62], ['F4', 1.0, 0.66],
      ['G4', 1.5, 0.68], ['F4', 0.5, 0.66], ['E4', 1.5, 0.66], [null, 0.5],
      ['Bb4', 1.0, 0.68], ['D5', 1.0, 0.72], ['G5', 1.0, 0.74], ['F5', 0.5, 0.7], ['E5', 0.5, 0.68],
      ['C5', 1.5, 0.7], ['A4', 0.5, 0.66], ['F4', 1.0, 0.64], ['A4', 1.0, 0.66],
      ['Bb4', 1.0, 0.68], ['G4', 1.0, 0.66], ['F4', 1.0, 0.66], ['G4', 1.0, 0.68],
      ['E4', 1.5, 0.68], ['G4', 0.5, 0.68], ['C5', 1.5, 0.7], [null, 0.5],
    ]),
  ];

  return {
    id: 'autumn_voyage',
    name: 'Autumn Road',
    zone: 'lumbridge_road',
    unlockHint: 'Unlocked along the Lumbridge Roads & Farms',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Cheerful wandering F-major medieval lute, flute, oboe, and pizzicato road & farm theme.',
    channels: [
      { voice: 'lute', pan: -0.26, gain: 0.9, notes: luteNotes },
      { voice: 'flute', pan: 0.16, gain: 0.94, notes: fluteNotes },
      { voice: 'woodwind', pan: -0.14, gain: 0.76, notes: oboeNotes },
      { voice: 'pizzicato', pan: 0.24, gain: 0.72, notes: pizzNotes },
      { voice: 'bass', pan: 0, gain: 0.84, notes: bassNotes },
    ],
    percussion: { pan: 0.08, gain: 0.58, hits },
  };
}

// ===========================================================================
// 5. YESTERYEAR ("Southern Meadows") — Warm wistful D-major 3/4 harp & strings
// ===========================================================================
function buildYesteryear(): MusicTrackData {
  const bpm = 104;
  const beatsPerBar = 3;
  const totalBeats = 72; // 24 bars of 3/4 (~41.54s)

  const progression: ReadonlyArray<readonly [string, readonly string[]]> = [
    // Section A (Bars 0-7): D -> A/C# -> Bm -> F#m -> G -> D/F# -> Em7 -> A7
    ['D2', ['D3', 'A3', 'D4', 'F#4']],
    ['C#2', ['C#3', 'A3', 'C#4', 'E4']],
    ['B1', ['B2', 'F#3', 'B3', 'D4']],
    ['F#2', ['F#3', 'A3', 'C#4', 'F#4']],
    ['G2', ['G3', 'B3', 'D4', 'G4']],
    ['F#2', ['D3', 'A3', 'D4', 'F#4']],
    ['E2', ['E3', 'G3', 'B3', 'D4']],
    ['A1', ['A2', 'E3', 'A3', 'C#4']],

    // Section A' (Bars 8-15): D -> A/C# -> Bm -> G -> D/A -> A7 -> D -> D
    ['D2', ['D3', 'A3', 'D4', 'F#4']],
    ['C#2', ['C#3', 'A3', 'C#4', 'E4']],
    ['B1', ['B2', 'F#3', 'B3', 'D4']],
    ['G2', ['G3', 'B3', 'D4', 'G4']],
    ['A1', ['D3', 'A3', 'D4', 'F#4']],
    ['A1', ['A2', 'E3', 'G3', 'C#4']],
    ['D2', ['D3', 'A3', 'D4', 'F#4']],
    ['D2', ['D3', 'F#3', 'A3', 'D4']],

    // Section B (Bars 16-23 — Wistful B-minor Windmill bridge): Bm -> F#m -> G -> D -> Em -> Bm -> G -> A7
    ['B1', ['B2', 'F#3', 'B3', 'D4']],
    ['F#2', ['F#3', 'A3', 'C#4', 'F#4']],
    ['G2', ['G3', 'B3', 'D4', 'G4']],
    ['D2', ['D3', 'A3', 'D4', 'F#4']],
    ['E2', ['E3', 'G3', 'B3', 'E4']],
    ['B1', ['B2', 'F#3', 'B3', 'D4']],
    ['G2', ['G3', 'B3', 'D4', 'G4']],
    ['A1', ['A2', 'E3', 'A3', 'C#4']],
  ];

  const harpNotes: NoteEvent[] = [];
  const luteNotes: NoteEvent[] = [];
  const stringNotes: NoteEvent[] = [];
  const bassNotes: NoteEvent[] = [];
  const chimeNotes: NoteEvent[] = [];
  const hits: PercussionEvent[] = [];

  progression.forEach(([root, chord], bar) => {
    const s = bar * 3;
    // Tender flowing 3/4 harp arpeggios
    harpNotes.push(...arpeggio(s, 3, chord, 0.5, [0, 1, 2, 3, 2, 1], 0.66));

    // Gentle waltz lute accompaniment
    luteNotes.push(
      { beat: s + 0, dur: 1.0, note: chord[0], vel: 0.58 },
      { beat: s + 1, dur: 0.9, note: chord[2], vel: 0.5 },
      { beat: s + 2, dur: 0.9, note: chord[3], vel: 0.52 },
    );

    // Warm wistful bowed strings throughout
    stringNotes.push(...padChord(s, 3, [chord[0], chord[1], chord[2]], bar >= 16 ? 0.54 : 0.46));

    bassNotes.push(
      { beat: s, dur: 2.0, note: root, vel: 0.72 },
      { beat: s + 2, dur: 0.9, note: chord[0], vel: 0.56 },
    );

    if (bar % 4 === 0) {
      chimeNotes.push({ beat: s, dur: 2.5, note: chord[3], vel: 0.46 });
    }

    if (bar >= 8) {
      hits.push({ beat: s, kind: 'frame_low', vel: 0.38 });
      hits.push({ beat: s + 1, kind: 'shaker', vel: 0.28 });
      hits.push({ beat: s + 2, kind: 'shaker', vel: 0.3 });
    }
  });

  // Lyrical wistful flute waltz melody
  const fluteNotes: NoteEvent[] = melody(0, [
    // Section A
    ['F#5', 1.5, 0.84], ['E5', 0.5, 0.8], ['D5', 1.0, 0.82],
    ['E5', 1.5, 0.84], ['C#5', 0.5, 0.78], ['A4', 1.0, 0.76],
    ['B4', 1.5, 0.82], ['D5', 0.5, 0.84], ['F#5', 1.0, 0.88],
    ['C#5', 2.0, 0.82], ['A4', 1.0, 0.76],
    ['B4', 1.0, 0.8], ['D5', 1.0, 0.84], ['G5', 1.0, 0.88],
    ['F#5', 1.5, 0.86], ['E5', 0.5, 0.82], ['D5', 1.0, 0.8],
    ['E5', 1.5, 0.84], ['D5', 0.5, 0.8], ['B4', 1.0, 0.78],
    ['C#5', 2.0, 0.82], ['A4', 1.0, 0.76],

    // Section A'
    ['F#5', 1.5, 0.86], ['G5', 0.5, 0.88], ['A5', 1.0, 0.9],
    ['E5', 1.5, 0.86], ['F#5', 0.5, 0.86], ['G5', 1.0, 0.88],
    ['F#5', 1.5, 0.86], ['E5', 0.5, 0.82], ['D5', 1.0, 0.82],
    ['B4', 1.0, 0.8], ['D5', 1.0, 0.84], ['G5', 1.0, 0.88],
    ['F#5', 1.5, 0.86], ['D5', 0.5, 0.82], ['A4', 1.0, 0.78],
    ['E5', 1.5, 0.86], ['C#5', 0.5, 0.82], ['A4', 1.0, 0.78],
    ['D5', 2.5, 0.86], [null, 0.5],
    ['A4', 1.0, 0.78], ['B4', 1.0, 0.8], ['C#5', 1.0, 0.82],

    // Section B — Tender B-minor Windmill memories
    ['D5', 1.5, 0.86], ['F#5', 0.5, 0.88], ['B4', 1.0, 0.8],
    ['C#5', 1.5, 0.84], ['A4', 0.5, 0.78], ['F#4', 1.0, 0.76],
    ['G4', 1.0, 0.78], ['B4', 1.0, 0.82], ['D5', 1.0, 0.86],
    ['A4', 2.0, 0.82], ['F#4', 1.0, 0.76],
    ['G4', 1.5, 0.8], ['B4', 0.5, 0.82], ['E5', 1.0, 0.86],
    ['D5', 1.5, 0.84], ['C#5', 0.5, 0.8], ['B4', 1.0, 0.8],
    ['B4', 1.0, 0.82], ['D5', 1.0, 0.86], ['G5', 1.0, 0.88],
    ['E5', 1.5, 0.86], ['C#5', 0.5, 0.82], ['A4', 1.0, 0.8],
  ]);

  return {
    id: 'yesteryear',
    name: 'Southern Meadows',
    zone: 'lumbridge_mill',
    unlockHint: 'Unlocked in Lumbridge South, Windmill & Sheep Pasture',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Warm wistful D-major 3/4 waltz with Celtic harp, bowed strings, and nostalgic flute for Lumbridge South & Mill.',
    channels: [
      { voice: 'harp', pan: -0.26, gain: 0.9, notes: harpNotes },
      { voice: 'flute', pan: 0.12, gain: 0.94, notes: fluteNotes },
      { voice: 'strings', pan: 0, gain: 0.82, notes: stringNotes },
      { voice: 'lute', pan: 0.26, gain: 0.74, notes: luteNotes },
      { voice: 'chime', pan: -0.16, gain: 0.58, notes: chimeNotes },
      { voice: 'bass', pan: -0.04, gain: 0.82, notes: bassNotes },
    ],
    percussion: { pan: 0.06, gain: 0.42, hits },
  };
}

// ===========================================================================
// 6. FLUTE SALAD ("Whispering Woods") — Playful G-major baroque flute duet!
// ===========================================================================
function buildFluteSalad(): MusicTrackData {
  const bpm = 114;
  const beatsPerBar = 4;
  const totalBeats = 64; // 16 bars (~33.68s)

  const chords: ReadonlyArray<readonly [string, readonly string[]]> = [
    // Section A: G -> D -> Em -> C -> G -> C -> Am -> D7
    ['G2', ['G3', 'B3', 'D4', 'G4']],
    ['D2', ['D3', 'F#3', 'A3', 'D4']],
    ['E2', ['E3', 'G3', 'B3', 'E4']],
    ['C2', ['C3', 'E3', 'G3', 'C4']],
    ['G2', ['G3', 'B3', 'D4', 'G4']],
    ['C2', ['C3', 'E3', 'G3', 'C4']],
    ['A2', ['A3', 'C4', 'E4', 'A4']],
    ['D2', ['D3', 'F#3', 'A3', 'C4']],

    // Section B: Em -> B7 -> Em -> C -> G -> D -> C/D7 -> G
    ['E2', ['E3', 'G3', 'B3', 'E4']],
    ['B1', ['B2', 'D#3', 'F#3', 'B3']],
    ['E2', ['E3', 'G3', 'B3', 'E4']],
    ['C2', ['C3', 'E3', 'G3', 'C4']],
    ['G2', ['G3', 'B3', 'D4', 'G4']],
    ['D2', ['D3', 'F#3', 'A3', 'D4']],
    ['C2', ['C3', 'E3', 'G3', 'C4']],
    ['D2', ['D3', 'F#3', 'A3', 'C4']],
  ];

  const harpsichordNotes: NoteEvent[] = [];
  const pizzNotes: NoteEvent[] = [];
  const bassNotes: NoteEvent[] = [];
  const hits: PercussionEvent[] = [];

  chords.forEach(([root, chord], bar) => {
    const s = bar * 4;
    // Crisp playful baroque harpsichord continuo
    harpsichordNotes.push(...arpeggio(s, 4, chord, 0.5, [0, 2, 1, 3, 0, 2, 3, 1], 0.62));

    // Cheeky bouncing pizzicato strings (classic Flute Salad pluck!)
    pizzNotes.push(
      { beat: s + 0, dur: 0.35, note: chord[0], vel: 0.72 },
      { beat: s + 0.5, dur: 0.3, note: chord[2], vel: 0.56 },
      { beat: s + 1.0, dur: 0.35, note: chord[1], vel: 0.64 },
      { beat: s + 1.5, dur: 0.3, note: chord[3], vel: 0.58 },
      { beat: s + 2.0, dur: 0.35, note: chord[0], vel: 0.7 },
      { beat: s + 2.5, dur: 0.3, note: chord[2], vel: 0.58 },
      { beat: s + 3.0, dur: 0.35, note: chord[3], vel: 0.66 },
      { beat: s + 3.5, dur: 0.3, note: chord[1], vel: 0.54 },
    );

    bassNotes.push(
      { beat: s + 0, dur: 0.9, note: root, vel: 0.74 },
      { beat: s + 1, dur: 0.9, note: chord[0], vel: 0.62 },
      { beat: s + 2, dur: 0.9, note: root, vel: 0.72 },
      { beat: s + 3, dur: 0.9, note: chord[1], vel: 0.64 },
    );

    hits.push(
      { beat: s + 0, kind: 'frame_high', vel: 0.44 },
      { beat: s + 1, kind: 'shaker', vel: 0.36 },
      { beat: s + 2, kind: 'rim', vel: 0.42 },
      { beat: s + 3, kind: 'shaker', vel: 0.38 },
    );
    if (bar % 2 === 1) {
      hits.push({ beat: s + 3.5, kind: 'triangle_bell', note: 'D6', vel: 0.36 });
    }
  });

  // Flute 1 (Left-panned playful leaping baroque lead)
  const flute1Notes: NoteEvent[] = melody(0, [
    ['G5', 0.5, 0.86], ['A5', 0.5, 0.88], ['B5', 0.5, 0.9], ['G5', 0.5, 0.84], ['D5', 1.0, 0.82], ['B4', 1.0, 0.78],
    ['A4', 0.5, 0.8], ['D5', 0.5, 0.84], ['F#5', 0.5, 0.88], ['E5', 0.5, 0.84], ['D5', 1.5, 0.82], [null, 0.5],
    ['E5', 0.5, 0.84], ['F#5', 0.5, 0.86], ['G5', 0.5, 0.88], ['E5', 0.5, 0.84], ['B4', 1.0, 0.8], ['E5', 1.0, 0.84],
    ['C5', 0.5, 0.82], ['E5', 0.5, 0.86], ['G5', 1.0, 0.88], ['E5', 1.5, 0.84], [null, 0.5],
    ['D5', 0.5, 0.84], ['G5', 0.5, 0.88], ['B5', 1.0, 0.9], ['A5', 0.5, 0.86], ['G5', 0.5, 0.86], ['D5', 1.0, 0.82],
    ['E5', 0.5, 0.84], ['G5', 0.5, 0.88], ['C6', 1.0, 0.9], ['B5', 0.5, 0.86], ['G5', 0.5, 0.84], ['E5', 1.0, 0.82],
    ['A5', 0.5, 0.88], ['G5', 0.5, 0.86], ['E5', 0.5, 0.84], ['C5', 0.5, 0.82], ['E5', 1.0, 0.84], ['A5', 1.0, 0.88],
    ['F#5', 1.0, 0.86], ['D5', 0.5, 0.82], ['E5', 0.5, 0.84], ['F#5', 1.5, 0.88], [null, 0.5],

    // Section B — Cheeky woodland chase
    ['G5', 0.5, 0.88], ['F#5', 0.5, 0.86], ['E5', 0.5, 0.84], ['B4', 0.5, 0.8], ['E5', 1.0, 0.86], ['G5', 1.0, 0.88],
    ['F#5', 0.5, 0.86], ['D#5', 0.5, 0.84], ['B4', 0.5, 0.82], ['D#5', 0.5, 0.84], ['F#5', 1.5, 0.88], [null, 0.5],
    ['E5', 0.5, 0.86], ['G5', 0.5, 0.88], ['B5', 0.5, 0.92], ['A5', 0.5, 0.88], ['G5', 1.0, 0.86], ['E5', 1.0, 0.84],
    ['G5', 0.5, 0.86], ['E5', 0.5, 0.84], ['C5', 1.0, 0.82], ['E5', 1.0, 0.86], ['G5', 1.0, 0.88],
    ['B5', 0.5, 0.9], ['A5', 0.5, 0.88], ['G5', 0.5, 0.86], ['D5', 0.5, 0.82], ['B4', 1.0, 0.8], ['G5', 1.0, 0.88],
    ['F#5', 0.5, 0.86], ['E5', 0.5, 0.84], ['D5', 0.5, 0.82], ['A4', 0.5, 0.8], ['D5', 1.0, 0.84], ['F#5', 1.0, 0.88],
    ['E5', 0.5, 0.86], ['G5', 0.5, 0.88], ['C6', 1.0, 0.9], ['B5', 0.5, 0.88], ['A5', 0.5, 0.86], ['G5', 1.0, 0.86],
    ['F#5', 0.5, 0.86], ['E5', 0.5, 0.84], ['D5', 0.5, 0.84], ['E5', 0.5, 0.86], ['F#5', 1.5, 0.88], [null, 0.5],
  ]);

  // Flute 2 (Right-panned imitative baroque duet & sparkling thirds!)
  const flute2Notes: NoteEvent[] = melody(0, [
    [null, 1.0], ['D5', 0.5, 0.72], ['G5', 0.5, 0.76], ['B4', 1.0, 0.72], ['G4', 1.0, 0.68],
    [null, 1.0], ['A4', 0.5, 0.72], ['C5', 0.5, 0.74], ['A4', 1.5, 0.72], ['F#4', 0.5, 0.7],
    [null, 1.0], ['B4', 0.5, 0.74], ['E5', 0.5, 0.76], ['G4', 1.0, 0.7], ['B4', 1.0, 0.74],
    ['E4', 0.5, 0.7], ['G4', 0.5, 0.74], ['C5', 1.0, 0.76], ['C5', 1.5, 0.74], [null, 0.5],
    ['B4', 0.5, 0.74], ['D5', 0.5, 0.78], ['G5', 1.0, 0.8], ['F#5', 0.5, 0.76], ['D5', 0.5, 0.74], ['B4', 1.0, 0.72],
    ['C5', 0.5, 0.74], ['E5', 0.5, 0.78], ['G5', 1.0, 0.8], ['G5', 0.5, 0.76], ['E5', 0.5, 0.74], ['C5', 1.0, 0.72],
    ['C5', 0.5, 0.76], ['E5', 0.5, 0.78], ['C5', 0.5, 0.74], ['A4', 0.5, 0.72], ['C5', 1.0, 0.74], ['E5', 1.0, 0.78],
    ['D5', 1.0, 0.76], ['A4', 0.5, 0.72], ['C5', 0.5, 0.74], ['D5', 1.5, 0.78], [null, 0.5],

    // Section B duet in lively 3rds & call-and-response!
    ['E5', 0.5, 0.76], ['D5', 0.5, 0.74], ['B4', 0.5, 0.72], ['G4', 0.5, 0.7], ['B4', 1.0, 0.74], ['E5', 1.0, 0.78],
    ['D#5', 0.5, 0.76], ['B4', 0.5, 0.74], ['F#4', 0.5, 0.7], ['B4', 0.5, 0.74], ['D#5', 1.5, 0.78], [null, 0.5],
    ['B4', 0.5, 0.74], ['E5', 0.5, 0.78], ['G5', 0.5, 0.8], ['F#5', 0.5, 0.76], ['E5', 1.0, 0.76], ['B4', 1.0, 0.72],
    ['E5', 0.5, 0.76], ['C5', 0.5, 0.74], ['G4', 1.0, 0.72], ['C5', 1.0, 0.76], ['E5', 1.0, 0.78],
    ['G5', 0.5, 0.8], ['F#5', 0.5, 0.76], ['D5', 0.5, 0.74], ['B4', 0.5, 0.72], ['G4', 1.0, 0.7], ['D5', 1.0, 0.76],
    ['D5', 0.5, 0.76], ['C5', 0.5, 0.74], ['A4', 0.5, 0.72], ['F#4', 0.5, 0.7], ['A4', 1.0, 0.74], ['D5', 1.0, 0.78],
    ['C5', 0.5, 0.76], ['E5', 0.5, 0.78], ['G5', 1.0, 0.8], ['G5', 0.5, 0.78], ['F#5', 0.5, 0.76], ['E5', 1.0, 0.76],
    ['D5', 0.5, 0.76], ['C5', 0.5, 0.74], ['A4', 0.5, 0.72], ['C5', 0.5, 0.76], ['D5', 1.5, 0.78], [null, 0.5],
  ]);

  return {
    id: 'flute_salad',
    name: 'Whispering Woods',
    zone: 'lumbridge_woods',
    unlockHint: 'Unlocked in Lumbridge Woods & Draynor Forest',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Playful G-major baroque twin-flute duet with harpsichord continuo and cheeky pizzicato strings.',
    channels: [
      { voice: 'flute', pan: -0.28, gain: 0.94, notes: flute1Notes },
      { voice: 'flute', pan: 0.3, gain: 0.86, notes: flute2Notes },
      { voice: 'harpsichord', pan: 0.12, gain: 0.72, notes: harpsichordNotes },
      { voice: 'pizzicato', pan: -0.16, gain: 0.82, notes: pizzNotes },
      { voice: 'bass', pan: 0, gain: 0.76, notes: bassNotes },
    ],
    percussion: { pan: 0.06, gain: 0.54, hits },
  };
}

// ===========================================================================
// 7. AL KHARID ("Sands of Al Kharid") — D Phrygian-Dominant oud & darbuka
// ===========================================================================
function buildAlKharid(): MusicTrackData {
  const bpm = 110;
  const beatsPerBar = 4;
  const totalBeats = 64; // 16 bars (~34.91s)

  const oudArpNotes: NoteEvent[] = [
    ...arpeggio(0, 4, ['D3', 'A3', 'D4', 'F#4'], 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.72),
    ...arpeggio(4, 4, ['Eb3', 'Bb3', 'Eb4', 'G4'], 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.7),
    ...arpeggio(8, 4, ['D3', 'A3', 'D4', 'F#4'], 0.5, [0, 1, 2, 3, 2, 1, 2, 3], 0.72),
    ...arpeggio(12, 4, ['C3', 'G3', 'C4', 'Eb4'], 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.68),
    ...arpeggio(16, 4, ['D3', 'A3', 'D4', 'F#4'], 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.74),
    ...arpeggio(20, 4, ['Eb3', 'Bb3', 'Eb4', 'G4'], 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.72),
    ...arpeggio(24, 4, ['G3', 'Bb3', 'D4', 'G4'], 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.72),
    ...arpeggio(28, 4, ['D3', 'A3', 'D4', 'F#4'], 0.5, [0, 1, 2, 3, 2, 3, 1, 2], 0.74),

    ...arpeggio(32, 4, ['G3', 'Bb3', 'D4', 'G4'], 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.74),
    ...arpeggio(36, 4, ['F3', 'A3', 'C4', 'F4'], 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.72),
    ...arpeggio(40, 4, ['Eb3', 'G3', 'Bb3', 'Eb4'], 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.74),
    ...arpeggio(44, 4, ['D3', 'A3', 'D4', 'F#4'], 0.5, [0, 1, 2, 3, 2, 1, 2, 1], 0.72),
    ...arpeggio(48, 4, ['C3', 'G3', 'C4', 'Eb4'], 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.74),
    ...arpeggio(52, 4, ['Eb3', 'G3', 'Bb3', 'Eb4'], 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.74),
    ...arpeggio(56, 4, ['C3', 'G3', 'Bb3', 'Eb4'], 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.74),
    ...arpeggio(60, 4, ['D3', 'A3', 'D4', 'F#4'], 0.5, [0, 1, 2, 3, 2, 1, 0, 2], 0.76),
  ];

  const oudLeadNotes: NoteEvent[] = melody(0, [
    ['D4', 1.0, 0.86], ['F#4', 0.5, 0.88], ['G4', 0.5, 0.86], ['A4', 1.5, 0.92], ['G4', 0.5, 0.84],
    ['Bb4', 1.0, 0.9], ['G4', 0.5, 0.84], ['Eb4', 1.5, 0.86], ['F#4', 1.0, 0.88],
    ['G4', 0.5, 0.86], ['F#4', 0.5, 0.88], ['Eb4', 1.0, 0.84], ['D4', 1.5, 0.86], [null, 0.5],
    ['C4', 1.0, 0.82], ['Eb4', 1.0, 0.86], ['G4', 1.0, 0.88], ['F#4', 0.5, 0.84], ['Eb4', 0.5, 0.82],
    ['D4', 1.0, 0.86], ['A4', 1.0, 0.92], ['Bb4', 0.5, 0.9], ['A4', 0.5, 0.88], ['G4', 0.5, 0.86], ['F#4', 0.5, 0.88],
    ['Eb4', 1.0, 0.86], ['G4', 1.0, 0.9], ['Bb4', 1.5, 0.92], ['A4', 0.5, 0.86],
    ['G4', 1.0, 0.88], ['Bb4', 0.5, 0.9], ['A4', 0.5, 0.88], ['G4', 1.0, 0.86], ['Eb4', 1.0, 0.84],
    ['F#4', 1.5, 0.9], ['Eb4', 0.5, 0.84], ['D4', 1.5, 0.88], [null, 0.5],

    ['G4', 1.0, 0.88], ['Bb4', 1.0, 0.92], ['D5', 1.5, 0.95], ['C5', 0.5, 0.88],
    ['A4', 1.5, 0.88], ['C5', 0.5, 0.9], ['Bb4', 1.0, 0.88], ['A4', 1.0, 0.84],
    ['G4', 1.0, 0.86], ['Bb4', 1.0, 0.9], ['Eb5', 1.5, 0.94], ['D5', 0.5, 0.88],
    ['A4', 1.5, 0.9], ['G4', 0.5, 0.86], ['F#4', 1.5, 0.88], [null, 0.5],
    ['C5', 1.0, 0.9], ['Bb4', 0.5, 0.86], ['A4', 0.5, 0.86], ['G4', 1.0, 0.86], ['Eb4', 1.0, 0.84],
    ['G4', 1.0, 0.88], ['Bb4', 1.0, 0.9], ['A4', 0.5, 0.88], ['G4', 0.5, 0.86], ['F#4', 1.0, 0.88],
    ['Eb4', 1.0, 0.86], ['G4', 1.0, 0.88], ['F#4', 1.0, 0.9], ['Eb4', 1.0, 0.86],
    ['D4', 2.5, 0.9], ['A4', 0.5, 0.84], ['G4', 0.5, 0.82], ['F#4', 0.5, 0.84],
  ]);

  const desertFluteNotes: NoteEvent[] = [
    ...melody(16, [
      ['D5', 1.5, 0.8], ['F#5', 0.5, 0.84], ['G5', 1.0, 0.86], ['F#5', 0.5, 0.82], ['Eb5', 0.5, 0.8],
      ['Eb5', 1.5, 0.82], ['D5', 0.5, 0.78], ['Bb4', 1.5, 0.76], [null, 0.5],
      ['G5', 1.0, 0.84], ['F#5', 0.5, 0.82], ['Eb5', 0.5, 0.8], ['D5', 1.0, 0.8], ['C5', 1.0, 0.78],
      ['D5', 2.0, 0.84], ['F#5', 0.5, 0.82], ['Eb5', 0.5, 0.78], ['D5', 1.0, 0.8],
    ]),
    ...melody(32, [
      ['Bb5', 1.5, 0.84], ['A5', 0.5, 0.8], ['G5', 1.5, 0.82], ['D5', 0.5, 0.76],
      ['F5', 1.5, 0.82], ['Eb5', 0.5, 0.78], ['C5', 1.5, 0.76], [null, 0.5],
      ['G5', 1.5, 0.84], ['F5', 0.5, 0.8], ['Eb5', 1.5, 0.82], ['D5', 0.5, 0.78],
      ['F#5', 2.0, 0.86], ['Eb5', 0.5, 0.8], ['D5', 1.0, 0.8], [null, 0.5],
      ['Eb5', 1.0, 0.82], ['D5', 0.5, 0.8], ['C5', 0.5, 0.78], ['Bb4', 1.0, 0.76], ['G4', 1.0, 0.74],
      ['Bb4', 1.0, 0.78], ['Eb5', 1.0, 0.82], ['D5', 1.0, 0.8], ['C5', 1.0, 0.78],
      ['Eb5', 1.0, 0.82], ['F#5', 1.0, 0.86], ['Eb5', 1.0, 0.82], ['D5', 1.0, 0.8],
      ['D5', 3.0, 0.84], [null, 1.0],
    ]),
  ];

  const stringNotes: NoteEvent[] = [
    ...padChord(0, 4, ['D3', 'A3', 'F#4'], 0.44),
    ...padChord(4, 4, ['Eb3', 'Bb3', 'G4'], 0.44),
    ...padChord(8, 4, ['D3', 'A3', 'F#4'], 0.44),
    ...padChord(12, 4, ['C3', 'G3', 'Eb4'], 0.44),
    ...padChord(16, 4, ['D3', 'A3', 'F#4'], 0.48),
    ...padChord(20, 4, ['Eb3', 'Bb3', 'G4'], 0.48),
    ...padChord(24, 4, ['D3', 'G3', 'Bb3'], 0.5),
    ...padChord(28, 4, ['D3', 'A3', 'F#4'], 0.5),
    ...padChord(32, 4, ['D3', 'G3', 'Bb3'], 0.52),
    ...padChord(36, 4, ['C3', 'F3', 'A3'], 0.5),
    ...padChord(40, 4, ['Eb3', 'G3', 'Bb3'], 0.52),
    ...padChord(44, 4, ['D3', 'A3', 'F#4'], 0.52),
    ...padChord(48, 4, ['C3', 'G3', 'Eb4'], 0.52),
    ...padChord(52, 4, ['Eb3', 'G3', 'Bb3'], 0.52),
    ...padChord(56, 4, ['C3', 'G3', 'Bb3'], 0.52),
    ...padChord(60, 4, ['D3', 'A3', 'F#4'], 0.54),
  ];

  const bassRoots = [
    'D2', 'Eb2', 'D2', 'C2', 'D2', 'Eb2', 'G2', 'D2',
    'G2', 'F2', 'Eb2', 'D2', 'C2', 'Eb2', 'C2', 'D2',
  ];
  const bassNotes: NoteEvent[] = [];
  bassRoots.forEach((root, bar) => {
    const b = bar * 4;
    bassNotes.push({ beat: b + 0, dur: 1.4, note: root, vel: 0.78 });
    bassNotes.push({ beat: b + 1.5, dur: 0.45, note: root, vel: 0.64 });
    bassNotes.push({ beat: b + 2.0, dur: 1.0, note: 'A1', vel: 0.68 });
    bassNotes.push({ beat: b + 3.0, dur: 0.85, note: root, vel: 0.7 });
  });

  // Authentic Middle-Eastern Maqsum darbuka + tambourine groove
  const hits: PercussionEvent[] = [];
  for (let bar = 0; bar < 16; bar++) {
    const b = bar * 4;
    hits.push({ beat: b + 0.0, kind: 'darbuka_doum', vel: 0.88 });
    hits.push({ beat: b + 0.5, kind: 'darbuka_tek', vel: 0.68 });
    hits.push({ beat: b + 1.5, kind: 'darbuka_tek', vel: 0.72 });
    hits.push({ beat: b + 2.0, kind: 'darbuka_doum', vel: 0.82 });
    hits.push({ beat: b + 3.0, kind: 'darbuka_tek', vel: 0.74 });
    hits.push({ beat: b + 3.5, kind: 'darbuka_tek', vel: 0.56 });
    if (bar >= 4) {
      hits.push({ beat: b + 1.0, kind: 'tambourine', vel: 0.42 });
      hits.push({ beat: b + 2.5, kind: 'shaker', vel: 0.36 });
      hits.push({ beat: b + 3.0, kind: 'tambourine', vel: 0.46 });
    }
    if (bar === 7 || bar === 15) {
      hits.push({ beat: b + 3.25, kind: 'darbuka_tek', vel: 0.72 });
      hits.push({ beat: b + 3.75, kind: 'darbuka_tek', vel: 0.8 });
    }
  }

  return {
    id: 'al_kharid',
    name: 'Sands of Al Kharid',
    zone: 'al_kharid',
    unlockHint: 'Unlocked in Al Kharid Desert, Palace & Oasis',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Exotic D Phrygian-dominant plucked oud, desert flute, and Maqsum darbuka for Al Kharid.',
    channels: [
      { voice: 'oud', pan: -0.14, gain: 0.96, notes: oudLeadNotes },
      { voice: 'oud', pan: -0.3, gain: 0.66, notes: oudArpNotes },
      { voice: 'flute', pan: 0.24, gain: 0.86, notes: desertFluteNotes },
      { voice: 'strings', pan: 0, gain: 0.74, notes: stringNotes },
      { voice: 'bass', pan: 0.04, gain: 0.84, notes: bassNotes },
    ],
    percussion: { pan: 0.08, gain: 0.82, hits },
  };
}

// ===========================================================================
// 8. SPOOKY ("Manor of Shadows") — Eerie C-minor harpsichord & gothic organ!
// ===========================================================================
function buildSpooky(): MusicTrackData {
  const bpm = 94;
  const beatsPerBar = 3; // Haunting 3/4 gothic ballroom waltz
  const totalBeats = 72; // 24 bars (~45.96s)

  const progression: ReadonlyArray<readonly [string, readonly string[], readonly string[]]> = [
    // Section A (Draynor Manor): Cm -> G7/B -> Cm -> Fm -> Ab -> Eb -> Ddim7 -> G7
    ['C2', ['C3', 'G3', 'C4', 'Eb4'], ['C3', 'Eb3', 'G3']],
    ['B1', ['D3', 'G3', 'B3', 'F4'], ['B2', 'D3', 'G3']],
    ['C2', ['C3', 'G3', 'C4', 'Eb4'], ['C3', 'Eb3', 'G3']],
    ['F2', ['F3', 'Ab3', 'C4', 'F4'], ['C3', 'F3', 'Ab3']],
    ['Ab1', ['Ab2', 'Eb3', 'Ab3', 'C4'], ['C3', 'Eb3', 'Ab3']],
    ['Eb2', ['Eb3', 'G3', 'Bb3', 'Eb4'], ['Bb2', 'Eb3', 'G3']],
    ['D2', ['D3', 'F3', 'Ab3', 'B3'], ['D3', 'F3', 'Ab3']],
    ['G1', ['G2', 'D3', 'G3', 'B3'], ['B2', 'D3', 'G3']],

    // Section B (Gothic Pipe Organ & Arcane Choir): Cm -> Bb -> Ab -> G7 -> Fm -> Cm/Eb -> Ab -> G7
    ['C2', ['C3', 'G3', 'C4', 'Eb4'], ['C3', 'G3', 'Eb4']],
    ['Bb1', ['Bb2', 'F3', 'Bb3', 'D4'], ['Bb2', 'F3', 'D4']],
    ['Ab1', ['Ab2', 'Eb3', 'Ab3', 'C4'], ['Ab2', 'Eb3', 'C4']],
    ['G1', ['G2', 'D3', 'G3', 'B3'], ['G2', 'D3', 'B3']],
    ['F2', ['F3', 'Ab3', 'C4', 'F4'], ['Ab2', 'C3', 'F3']],
    ['Eb2', ['Eb3', 'G3', 'C4', 'Eb4'], ['G2', 'C3', 'Eb3']],
    ['Ab1', ['Ab2', 'Eb3', 'Ab3', 'C4'], ['Ab2', 'C3', 'Eb3']],
    ['G1', ['G2', 'D3', 'F3', 'B3'], ['G2', 'B2', 'D3']],

    // Section C (Graveyard Twilight): Ab -> Fm -> Cm -> G7 -> Fm -> Ddim7 -> G7 -> Cm
    ['Ab1', ['Ab2', 'Eb3', 'Ab3', 'C4'], ['Ab2', 'Eb3', 'C4']],
    ['F2', ['F3', 'Ab3', 'C4', 'F4'], ['Ab2', 'F3', 'C4']],
    ['C2', ['C3', 'G3', 'C4', 'Eb4'], ['G2', 'Eb3', 'C4']],
    ['G1', ['G2', 'D3', 'G3', 'B3'], ['G2', 'D3', 'B3']],
    ['F2', ['F3', 'Ab3', 'C4', 'F4'], ['Ab2', 'C3', 'F3']],
    ['D2', ['D3', 'F3', 'Ab3', 'B3'], ['B2', 'D3', 'F3']],
    ['G1', ['G2', 'D3', 'F3', 'B3'], ['G2', 'B2', 'D3']],
    ['C2', ['C3', 'G3', 'C4', 'Eb4'], ['C3', 'Eb3', 'G3']],
  ];

  const harpsichordNotes: NoteEvent[] = [];
  const organNotes: NoteEvent[] = [];
  const pizzNotes: NoteEvent[] = [];
  const choirNotes: NoteEvent[] = [];
  const celloNotes: NoteEvent[] = [];
  const hits: PercussionEvent[] = [];

  progression.forEach(([root, hChord, organChord], bar) => {
    const s = bar * 3;
    // Spindly gothic harpsichord waltz arpeggios
    harpsichordNotes.push(...arpeggio(s, 3, hChord, 0.5, [0, 1, 2, 3, 2, 1], 0.66));

    // Cathedral pipe organ swells (eerie Draynor Manor & Graveyard signature!)
    organNotes.push(...padChord(s, 3, organChord, bar >= 8 && bar < 16 ? 0.64 : 0.48));

    // Creeping staccato pizzicato footsteps
    pizzNotes.push(
      { beat: s + 0, dur: 0.35, note: hChord[0], vel: 0.56 },
      { beat: s + 1, dur: 0.3, note: hChord[2], vel: 0.44 },
      { beat: s + 2, dur: 0.3, note: hChord[1], vel: 0.46 },
    );

    if (bar >= 8 && bar < 20) {
      choirNotes.push(...padChord(s, 3, [hChord[1], hChord[2], hChord[3]], 0.52));
    }

    celloNotes.push(
      { beat: s, dur: 2.2, note: root, vel: 0.78 },
      { beat: s + 2, dur: 0.85, note: hChord[1], vel: 0.58 },
    );

    hits.push({ beat: s, kind: bar % 4 === 0 ? 'timpani' : 'frame_low', note: root, vel: 0.44 });
    if (bar >= 8) {
      hits.push({ beat: s + 2, kind: 'rim', vel: 0.28 });
    }
  });

  const woodwindNotes: NoteEvent[] = melody(0, [
    // Section A
    ['G4', 1.5, 0.82], ['Eb4', 0.5, 0.78], ['C4', 1.0, 0.76],
    ['D4', 1.5, 0.8], ['B3', 0.5, 0.76], ['G4', 1.0, 0.84],
    ['Eb4', 1.5, 0.82], ['G4', 0.5, 0.84], ['C5', 1.0, 0.88],
    ['Ab4', 2.0, 0.86], ['F4', 1.0, 0.8],
    ['Eb4', 1.0, 0.8], ['Ab4', 1.0, 0.84], ['C5', 1.0, 0.88],
    ['Bb4', 1.5, 0.86], ['G4', 0.5, 0.8], ['Eb4', 1.0, 0.78],
    ['F4', 1.0, 0.82], ['Ab4', 1.0, 0.86], ['B4', 1.0, 0.88],
    ['G4', 2.5, 0.84], [null, 0.5],

    // Section B
    ['C5', 1.5, 0.88], ['D5', 0.5, 0.86], ['Eb5', 1.0, 0.9],
    ['D5', 1.5, 0.88], ['C5', 0.5, 0.84], ['Bb4', 1.0, 0.82],
    ['C5', 1.5, 0.86], ['Bb4', 0.5, 0.82], ['Ab4', 1.0, 0.82],
    ['G4', 2.0, 0.84], ['B4', 1.0, 0.86],
    ['C5', 1.5, 0.88], ['Ab4', 0.5, 0.84], ['F4', 1.0, 0.82],
    ['G4', 1.5, 0.84], ['Eb4', 0.5, 0.8], ['C4', 1.0, 0.78],
    ['Eb4', 1.0, 0.82], ['Ab4', 1.0, 0.86], ['C5', 1.0, 0.88],
    ['B4', 2.0, 0.88], ['G4', 1.0, 0.82],

    // Section C
    ['Eb5', 1.5, 0.88], ['C5', 0.5, 0.84], ['Ab4', 1.0, 0.82],
    ['C5', 1.5, 0.86], ['Ab4', 0.5, 0.82], ['F4', 1.0, 0.8],
    ['G4', 1.5, 0.84], ['Eb4', 0.5, 0.8], ['C4', 1.0, 0.78],
    ['D4', 1.5, 0.82], ['F4', 0.5, 0.82], ['B4', 1.0, 0.86],
    ['Ab4', 1.5, 0.84], ['G4', 0.5, 0.8], ['F4', 1.0, 0.8],
    ['F4', 1.0, 0.82], ['Ab4', 1.0, 0.84], ['D4', 1.0, 0.8],
    ['G4', 1.5, 0.84], ['F4', 0.5, 0.8], ['B3', 1.0, 0.82],
    ['C4', 2.5, 0.84], [null, 0.5],
  ]);

  const chimeNotes: NoteEvent[] = [
    { beat: 0, dur: 2.5, note: 'C5', vel: 0.54 },
    { beat: 12, dur: 2.5, note: 'Ab5', vel: 0.48 },
    { beat: 21, dur: 2.5, note: 'G5', vel: 0.52 },
    { beat: 24, dur: 2.5, note: 'C5', vel: 0.56 },
    { beat: 36, dur: 2.5, note: 'F5', vel: 0.5 },
    { beat: 48, dur: 2.5, note: 'Eb5', vel: 0.54 },
    { beat: 66, dur: 2.5, note: 'B4', vel: 0.52 },
    { beat: 69, dur: 3.0, note: 'C5', vel: 0.58 },
  ];

  return {
    id: 'spooky',
    name: 'Manor of Shadows',
    zone: 'draynor_manor',
    unlockHint: 'Unlocked in Draynor Manor, Graveyard & Wizard\'s Tower',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Eerie C-minor gothic harpsichord waltz, church pipe organ, dark oboe, and midnight bells for Draynor.',
    channels: [
      { voice: 'harpsichord', pan: 0.24, gain: 0.82, notes: harpsichordNotes },
      { voice: 'organ', pan: -0.06, gain: 0.78, notes: organNotes },
      { voice: 'woodwind', pan: -0.18, gain: 0.88, notes: woodwindNotes },
      { voice: 'pizzicato', pan: 0.16, gain: 0.62, notes: pizzNotes },
      { voice: 'choir', pan: 0, gain: 0.68, notes: choirNotes },
      { voice: 'chime', pan: -0.26, gain: 0.66, notes: chimeNotes },
      { voice: 'bass', pan: -0.04, gain: 0.84, notes: celloNotes },
    ],
    percussion: { pan: 0, gain: 0.52, hits },
  };
}

// ===========================================================================
// 9. MEDIEVAL ("Varrock Gates") — Regal Bb-major Renaissance brass & snare march
// ===========================================================================
function buildMedieval(): MusicTrackData {
  const bpm = 110;
  const beatsPerBar = 4;
  const totalBeats = 64; // 16 bars (~34.91s)

  const chords: ReadonlyArray<readonly [string, string, readonly string[]]> = [
    // Section A (Royal Varrock March): Bb -> F/A -> Gm -> Dm -> Eb -> Bb/D -> Cm -> F7
    ['Bb1', 'F2', ['Bb3', 'D4', 'F4', 'Bb4']],
    ['A1', 'F2', ['A3', 'C4', 'F4', 'A4']],
    ['G1', 'D2', ['G3', 'Bb3', 'D4', 'G4']],
    ['D2', 'A1', ['A3', 'D4', 'F4', 'A4']],
    ['Eb2', 'Bb1', ['G3', 'Bb3', 'Eb4', 'G4']],
    ['D2', 'Bb1', ['F3', 'Bb3', 'D4', 'F4']],
    ['C2', 'G2', ['G3', 'C4', 'Eb4', 'G4']],
    ['F1', 'C2', ['A3', 'C4', 'F4', 'A4']],

    // Section B (Palace Courtyard & Guards): Gm -> Dm -> Eb -> Bb -> Cm -> Gm -> Eb/F7 -> Bb
    ['G1', 'D2', ['G3', 'Bb3', 'D4', 'G4']],
    ['D2', 'A1', ['A3', 'D4', 'F4', 'A4']],
    ['Eb2', 'Bb1', ['G3', 'Bb3', 'Eb4', 'G4']],
    ['Bb1', 'F2', ['F3', 'Bb3', 'D4', 'F4']],
    ['C2', 'G2', ['G3', 'C4', 'Eb4', 'G4']],
    ['G1', 'D2', ['G3', 'Bb3', 'D4', 'G4']],
    ['Eb2', 'F1', ['G3', 'C4', 'Eb4', 'F4']],
    ['Bb1', 'F1', ['F3', 'Bb3', 'D4', 'Bb4']],
  ];

  const stringNotes: NoteEvent[] = [];
  const harpsichordNotes: NoteEvent[] = [];
  const bassNotes: NoteEvent[] = [];
  const hits: PercussionEvent[] = [];

  chords.forEach(([b1, b2, chord], bar) => {
    const s = bar * 4;
    stringNotes.push(...padChord(s, 4, [chord[0], chord[1], chord[2]], bar >= 8 ? 0.64 : 0.56));
    harpsichordNotes.push(...arpeggio(s, 4, chord, 0.5, [0, 1, 2, 3, 2, 1, 0, 2], 0.54));

    // Stately marching royal bass
    bassNotes.push(
      { beat: s + 0, dur: 0.9, note: b1, vel: 0.84 },
      { beat: s + 1, dur: 0.9, note: b2, vel: 0.72 },
      { beat: s + 2, dur: 0.9, note: b1, vel: 0.82 },
      { beat: s + 3, dur: 0.9, note: b2, vel: 0.74 },
    );

    // Classic Renaissance military snare march + timpani!
    hits.push(
      { beat: s + 0, kind: 'timpani', note: b1, vel: 0.78 },
      { beat: s + 0, kind: 'snare', vel: 0.66 },
      { beat: s + 1, kind: 'snare', vel: 0.46 },
      { beat: s + 1.5, kind: 'snare', vel: 0.4 },
      { beat: s + 2, kind: 'timpani', note: b2, vel: 0.66 },
      { beat: s + 2, kind: 'snare', vel: 0.62 },
      { beat: s + 3, kind: 'snare', vel: 0.52 },
      { beat: s + 3.5, kind: 'snare', vel: 0.44 },
    );
    if (bar === 7 || bar === 15) {
      hits.push(
        { beat: s + 2.75, kind: 'snare', vel: 0.52 },
        { beat: s + 3.25, kind: 'snare', vel: 0.62 },
        { beat: s + 3.75, kind: 'snare', vel: 0.72 },
      );
    }
  });

  // Regal Varrock French Horn / Royal Brass March Melody
  const brassNotes: NoteEvent[] = melody(0, [
    // Section A
    ['F4', 0.5, 0.86], ['Bb4', 1.0, 0.92], ['D5', 0.5, 0.92], ['F5', 1.0, 0.96], ['D5', 1.0, 0.88],
    ['C5', 1.5, 0.9], ['A4', 0.5, 0.84], ['F4', 1.5, 0.84], ['A4', 0.5, 0.86],
    ['Bb4', 1.0, 0.88], ['G4', 0.5, 0.84], ['Bb4', 0.5, 0.88], ['D5', 1.5, 0.94], ['C5', 0.5, 0.88],
    ['A4', 2.0, 0.88], ['F4', 1.5, 0.82], [null, 0.5],
    ['G4', 1.0, 0.86], ['Bb4', 0.5, 0.88], ['Eb5', 0.5, 0.94], ['D5', 1.0, 0.9], ['C5', 1.0, 0.88],
    ['D5', 1.5, 0.92], ['Bb4', 0.5, 0.86], ['F4', 1.5, 0.84], ['Bb4', 0.5, 0.88],
    ['C5', 1.0, 0.9], ['Eb5', 0.5, 0.92], ['D5', 0.5, 0.88], ['C5', 1.0, 0.88], ['Bb4', 1.0, 0.86],
    ['A4', 1.5, 0.9], ['C5', 0.5, 0.92], ['F5', 1.5, 0.96], [null, 0.5],

    // Section B — Royal Palace Promenade
    ['G5', 1.5, 0.96], ['F5', 0.5, 0.9], ['D5', 1.0, 0.9], ['Bb4', 1.0, 0.86],
    ['A4', 1.0, 0.88], ['D5', 1.0, 0.92], ['F5', 1.5, 0.96], ['D5', 0.5, 0.9],
    ['Eb5', 1.5, 0.94], ['D5', 0.5, 0.88], ['Bb4', 1.0, 0.88], ['G4', 1.0, 0.84],
    ['F4', 1.0, 0.86], ['Bb4', 1.0, 0.92], ['D5', 1.5, 0.94], [null, 0.5],
    ['Eb5', 1.0, 0.92], ['D5', 0.5, 0.88], ['C5', 0.5, 0.88], ['G4', 1.0, 0.86], ['C5', 1.0, 0.9],
    ['D5', 1.5, 0.92], ['C5', 0.5, 0.88], ['Bb4', 1.0, 0.88], ['G4', 1.0, 0.84],
    ['Eb5', 1.0, 0.94], ['C5', 1.0, 0.9], ['A4', 1.0, 0.9], ['C5', 1.0, 0.94],
    ['Bb4', 2.5, 0.96], ['F4', 0.5, 0.84], ['A4', 0.5, 0.86], ['C5', 0.5, 0.88],
  ]);

  // Court oboe doubling/harmony in Section B
  const oboeNotes: NoteEvent[] = melody(32, [
    ['Bb4', 1.5, 0.72], ['A4', 0.5, 0.68], ['G4', 1.0, 0.68], ['D4', 1.0, 0.64],
    ['F4', 1.0, 0.68], ['A4', 1.0, 0.72], ['D5', 1.5, 0.74], ['A4', 0.5, 0.68],
    ['G4', 1.5, 0.7], ['F4', 0.5, 0.66], ['Eb4', 1.0, 0.66], ['Bb4', 1.0, 0.7],
    ['D4', 1.0, 0.66], ['F4', 1.0, 0.7], ['Bb4', 1.5, 0.72], [null, 0.5],
    ['C5', 1.0, 0.72], ['Bb4', 0.5, 0.68], ['G4', 0.5, 0.68], ['Eb4', 1.0, 0.66], ['G4', 1.0, 0.7],
    ['Bb4', 1.5, 0.72], ['A4', 0.5, 0.68], ['G4', 1.0, 0.68], ['D4', 1.0, 0.64],
    ['G4', 1.0, 0.7], ['Eb4', 1.0, 0.68], ['F4', 1.0, 0.7], ['A4', 1.0, 0.74],
    ['F4', 2.5, 0.74], [null, 1.5],
  ]);

  return {
    id: 'medieval',
    name: 'Varrock Gates',
    zone: 'varrock',
    unlockHint: 'Unlocked in Varrock Square & Palace',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Regal Bb-major Renaissance brass horn, strings, harpsichord, and marching snare theme for Varrock.',
    channels: [
      { voice: 'brass', pan: 0.06, gain: 0.94, notes: brassNotes },
      { voice: 'strings', pan: 0, gain: 0.84, notes: stringNotes },
      { voice: 'harpsichord', pan: 0.28, gain: 0.62, notes: harpsichordNotes },
      { voice: 'woodwind', pan: -0.22, gain: 0.74, notes: oboeNotes },
      { voice: 'bass', pan: -0.05, gain: 0.88, notes: bassNotes },
    ],
    percussion: { pan: 0.04, gain: 0.76, hits },
  };
}

// ===========================================================================
// 10. GRAND EXCHANGE ("Grand Exchange") — Bustling noble Eb-major merchant plaza
// ===========================================================================
function buildGrandExchange(): MusicTrackData {
  const bpm = 114;
  const beatsPerBar = 4;
  const totalBeats = 64; // 16 bars (~33.68s)

  const chords: ReadonlyArray<readonly [string, readonly string[]]> = [
    // Section A: Eb -> Bb/D -> Cm -> Gm -> Ab -> Eb/G -> Fm7 -> Bb7
    ['Eb2', ['Eb3', 'G3', 'Bb3', 'Eb4']],
    ['D2', ['D3', 'F3', 'Bb3', 'D4']],
    ['C2', ['C3', 'G3', 'C4', 'Eb4']],
    ['G1', ['G3', 'Bb3', 'D4', 'G4']],
    ['Ab1', ['Ab2', 'Eb3', 'Ab3', 'C4']],
    ['G1', ['G3', 'Bb3', 'Eb4', 'G4']],
    ['F1', ['F3', 'Ab3', 'C4', 'Eb4']],
    ['Bb1', ['F3', 'Bb3', 'D4', 'F4']],

    // Section B: Cm -> Ab -> Eb -> Bb -> Ab -> Bb -> Cm/Ab -> Bb7/Eb
    ['C2', ['C3', 'G3', 'C4', 'Eb4']],
    ['Ab1', ['Ab2', 'Eb3', 'Ab3', 'C4']],
    ['Eb2', ['Eb3', 'G3', 'Bb3', 'Eb4']],
    ['Bb1', ['F3', 'Bb3', 'D4', 'F4']],
    ['Ab1', ['Ab2', 'Eb3', 'Ab3', 'C4']],
    ['Bb1', ['F3', 'Bb3', 'D4', 'F4']],
    ['Ab1', ['Ab2', 'Eb3', 'Ab3', 'C4']],
    ['Bb1', ['F3', 'Bb3', 'D4', 'F4']],
  ];

  const harpsichordNotes: NoteEvent[] = [];
  const harpNotes: NoteEvent[] = [];
  const stringNotes: NoteEvent[] = [];
  const bassNotes: NoteEvent[] = [];
  const chimeNotes: NoteEvent[] = [];
  const hits: PercussionEvent[] = [];

  chords.forEach(([root, chord], bar) => {
    const s = bar * 4;
    // Bustling crisp merchant harpsichord arpeggios
    harpsichordNotes.push(...arpeggio(s, 4, chord, 0.5, [0, 1, 2, 3, 1, 2, 3, 2], 0.68));
    // Sweeping gilded concert-harp blooms on beats 0 & 2
    harpNotes.push(
      { beat: s + 0.0, dur: 1.4, note: chord[0], vel: 0.72 },
      { beat: s + 0.125, dur: 1.3, note: chord[1], vel: 0.66 },
      { beat: s + 0.25, dur: 1.2, note: chord[2], vel: 0.68 },
      { beat: s + 0.375, dur: 1.1, note: chord[3], vel: 0.74 },
      { beat: s + 2.0, dur: 1.2, note: chord[1], vel: 0.64 },
      { beat: s + 2.5, dur: 1.1, note: chord[3], vel: 0.68 },
    );

    stringNotes.push(...padChord(s, 4, [chord[0], chord[1], chord[2]], bar >= 8 ? 0.58 : 0.48));

    bassNotes.push(
      { beat: s + 0, dur: 1.8, note: root, vel: 0.8 },
      { beat: s + 2, dur: 1.8, note: chord[0], vel: 0.68 },
    );

    // Bright marble-plaza merchant bells & chimes!
    if (bar % 2 === 0 || bar === 15) {
      chimeNotes.push({ beat: s, dur: 2.0, note: chord[3], vel: 0.68 });
    }
    if (bar === 15) {
      chimeNotes.push({ beat: s + 2, dur: 2.0, note: 'Eb5', vel: 0.76 });
      chimeNotes.push({ beat: s + 2.25, dur: 1.75, note: 'Bb5', vel: 0.64 });
    }

    hits.push(
      { beat: s + 0, kind: 'timpani', note: root, vel: 0.66 },
      { beat: s + 1, kind: 'tambourine', vel: 0.42 },
      { beat: s + 2, kind: 'frame_low', vel: 0.5 },
      { beat: s + 3, kind: 'tambourine', vel: 0.48 },
    );
    if (bar % 2 === 1) {
      hits.push({ beat: s + 3.5, kind: 'triangle_bell', note: 'Eb6', vel: 0.42 });
    }
  });

  // Lively noble merchant flute lead
  const fluteNotes: NoteEvent[] = melody(0, [
    ['Bb4', 0.5, 0.84], ['Eb5', 1.0, 0.88], ['G5', 0.5, 0.92], ['F5', 1.0, 0.88], ['Eb5', 1.0, 0.84],
    ['D5', 1.5, 0.86], ['Bb4', 0.5, 0.8], ['F4', 1.0, 0.78], ['Bb4', 1.0, 0.84],
    ['C5', 1.0, 0.86], ['Eb5', 0.5, 0.88], ['G5', 0.5, 0.92], ['F5', 1.0, 0.88], ['Eb5', 1.0, 0.84],
    ['D5', 2.0, 0.86], ['Bb4', 1.5, 0.8], [null, 0.5],
    ['C5', 1.0, 0.86], ['Eb5', 1.0, 0.9], ['Ab5', 1.5, 0.94], ['G5', 0.5, 0.88],
    ['G5', 1.0, 0.9], ['F5', 0.5, 0.86], ['Eb5', 0.5, 0.86], ['Bb4', 1.5, 0.84], ['Eb5', 0.5, 0.86],
    ['F5', 1.0, 0.88], ['Ab5', 0.5, 0.92], ['G5', 0.5, 0.88], ['F5', 1.0, 0.86], ['Eb5', 1.0, 0.84],
    ['D5', 1.5, 0.88], ['Eb5', 0.5, 0.88], ['F5', 1.5, 0.92], [null, 0.5],

    // Section B — Bustling Grand Exchange Climax
    ['G5', 1.0, 0.92], ['Eb5', 0.5, 0.86], ['C5', 0.5, 0.84], ['Eb5', 1.0, 0.88], ['G5', 1.0, 0.92],
    ['Ab5', 1.5, 0.94], ['G5', 0.5, 0.88], ['Eb5', 1.0, 0.86], ['C5', 1.0, 0.84],
    ['Bb4', 1.0, 0.86], ['Eb5', 1.0, 0.9], ['G5', 1.5, 0.94], ['F5', 0.5, 0.88],
    ['F5', 2.0, 0.9], ['D5', 1.5, 0.86], [null, 0.5],
    ['Ab5', 1.0, 0.94], ['G5', 0.5, 0.9], ['F5', 0.5, 0.88], ['Eb5', 1.0, 0.88], ['C5', 1.0, 0.84],
    ['F5', 1.0, 0.9], ['D5', 0.5, 0.86], ['Bb4', 0.5, 0.84], ['D5', 1.0, 0.88], ['F5', 1.0, 0.92],
    ['G5', 1.0, 0.92], ['Ab5', 1.0, 0.94], ['G5', 1.0, 0.92], ['Eb5', 1.0, 0.88],
    ['F5', 1.5, 0.94], ['D5', 0.5, 0.88], ['Eb5', 2.0, 0.96],
  ]);

  // Noble brass counter-calls in Section B
  const brassNotes: NoteEvent[] = melody(32, [
    ['Eb4', 1.5, 0.72], ['G4', 0.5, 0.74], ['C5', 2.0, 0.78],
    ['C5', 1.5, 0.76], ['Bb4', 0.5, 0.72], ['Ab4', 2.0, 0.74],
    ['G4', 1.5, 0.74], ['Bb4', 0.5, 0.76], ['Eb5', 2.0, 0.8],
    ['D5', 2.0, 0.78], ['Bb4', 1.5, 0.72], [null, 0.5],
    ['C5', 1.5, 0.78], ['Ab4', 0.5, 0.74], ['Eb4', 2.0, 0.72],
    ['D5', 1.5, 0.78], ['Bb4', 0.5, 0.74], ['F4', 2.0, 0.72],
    ['Eb5', 1.5, 0.8], ['C5', 0.5, 0.76], ['Ab4', 2.0, 0.74],
    ['Bb4', 1.5, 0.8], ['D5', 0.5, 0.82], ['Eb5', 2.0, 0.84],
  ]);

  return {
    id: 'grand_exchange',
    name: 'Grand Exchange',
    zone: 'grand_exchange',
    unlockHint: 'Unlocked at the Grand Exchange Plaza',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Bustling noble Eb-major merchant harpsichord, concert harp, plaza chimes, flute, and warm brass.',
    channels: [
      { voice: 'harpsichord', pan: 0.26, gain: 0.8, notes: harpsichordNotes },
      { voice: 'harp', pan: -0.26, gain: 0.88, notes: harpNotes },
      { voice: 'flute', pan: 0.12, gain: 0.92, notes: fluteNotes },
      { voice: 'brass', pan: -0.1, gain: 0.74, notes: brassNotes },
      { voice: 'strings', pan: 0, gain: 0.76, notes: stringNotes },
      { voice: 'chime', pan: 0.2, gain: 0.78, notes: chimeNotes },
      { voice: 'bass', pan: -0.04, gain: 0.84, notes: bassNotes },
    ],
    percussion: { pan: 0, gain: 0.68, hits },
  };
}

// ===========================================================================
// 11. BARBARIANISM ("Barbarian Hall") — Rugged A-Dorian war drums, brass & fiddle
// ===========================================================================
function buildBarbarianism(): MusicTrackData {
  const bpm = 120;
  const beatsPerBar = 4;
  const totalBeats = 64; // 16 bars (~32.00s)

  const chords: ReadonlyArray<readonly [string, string, readonly string[]]> = [
    // Section A (A Dorian Nordic stomp): Am -> Am -> G -> G -> Am -> D (Dorian F#!) -> G -> Em
    ['A1', 'A1', ['A2', 'E3', 'A3']],
    ['A1', 'E1', ['A2', 'E3', 'C4']],
    ['G1', 'G1', ['G2', 'D3', 'G3']],
    ['G1', 'D1', ['G2', 'D3', 'B3']],
    ['A1', 'A1', ['A2', 'E3', 'A3']],
    ['D2', 'D1', ['D3', 'A3', 'F#4']],
    ['G1', 'G1', ['G2', 'D3', 'B3']],
    ['E1', 'E1', ['E2', 'B2', 'G3']],

    // Section B (Mead Hall War Chant): C -> G -> D -> Am -> F -> G -> Em -> Am
    ['C2', 'C2', ['C3', 'G3', 'E4']],
    ['G1', 'G1', ['G2', 'D3', 'B3']],
    ['D2', 'D1', ['D3', 'A3', 'F#4']],
    ['A1', 'A1', ['A2', 'E3', 'A3']],
    ['F1', 'F1', ['F2', 'C3', 'A3']],
    ['G1', 'G1', ['G2', 'D3', 'B3']],
    ['E1', 'E1', ['E2', 'B2', 'G3']],
    ['A1', 'A1', ['A2', 'E3', 'A3']],
  ];

  const luteNotes: NoteEvent[] = [];
  const brassNotes: NoteEvent[] = [];
  const bassNotes: NoteEvent[] = [];
  const hits: PercussionEvent[] = [];

  chords.forEach(([root, drumPitch, drone], bar) => {
    const s = bar * 4;
    // Percussive open-fifth Nordic lute chug
    for (let i = 0; i < 8; i++) {
      const beat = s + i * 0.5;
      const accent = i === 0 || i === 3 || i === 6 ? 0.78 : 0.54;
      luteNotes.push({ beat, dur: 0.36, note: drone[0], vel: accent });
      if (i % 2 === 0) {
        luteNotes.push({ beat, dur: 0.36, note: drone[1], vel: accent * 0.85 });
      }
    }

    // Gritty low warrior horn fifths on bar accents
    brassNotes.push(
      { beat: s + 0, dur: 1.6, note: drone[0], vel: bar >= 8 ? 0.84 : 0.74 },
      { beat: s + 0, dur: 1.6, note: drone[1], vel: bar >= 8 ? 0.76 : 0.66 },
      { beat: s + 2.5, dur: 1.2, note: drone[1], vel: 0.72 },
    );

    // Stomping low bass
    bassNotes.push(
      { beat: s + 0, dur: 1.3, note: root, vel: 0.88 },
      { beat: s + 1.5, dur: 0.45, note: root, vel: 0.76 },
      { beat: s + 2, dur: 0.9, note: root, vel: 0.84 },
      { beat: s + 3, dur: 0.85, note: root, vel: 0.82 },
    );

    // Rugged barbarian war-drum rhythm (BOOM - - boom | BOOM snap BOOM snap)
    hits.push(
      { beat: s + 0.0, kind: 'war_drum', note: drumPitch, vel: 0.94 },
      { beat: s + 0.0, kind: 'frame_low', vel: 0.72 },
      { beat: s + 1.0, kind: 'rim', vel: 0.52 },
      { beat: s + 1.5, kind: 'war_drum', note: drumPitch, vel: 0.74 },
      { beat: s + 2.0, kind: 'war_drum', note: drumPitch, vel: 0.86 },
      { beat: s + 2.0, kind: 'frame_high', vel: 0.68 },
      { beat: s + 3.0, kind: 'frame_low', vel: 0.72 },
      { beat: s + 3.5, kind: 'frame_high', vel: 0.64 },
    );
    if (bar === 7 || bar === 15) {
      hits.push(
        { beat: s + 2.5, kind: 'war_drum', note: 'E1', vel: 0.82 },
        { beat: s + 3.25, kind: 'war_drum', note: 'A1', vel: 0.88 },
        { beat: s + 3.75, kind: 'war_drum', note: 'A1', vel: 0.95 },
      );
    }
  });

  // Fiery rugged A-Dorian folk fiddle reel!
  const fiddleNotes: NoteEvent[] = melody(0, [
    // Section A
    ['A4', 0.5, 0.88], ['C5', 0.5, 0.9], ['D5', 0.5, 0.92], ['E5', 1.0, 0.96], ['D5', 0.5, 0.88], ['C5', 0.5, 0.88], ['A4', 0.5, 0.86],
    ['E5', 1.0, 0.94], ['G5', 0.5, 0.96], ['E5', 0.5, 0.9], ['D5', 1.0, 0.9], ['C5', 1.0, 0.86],
    ['B4', 0.5, 0.88], ['G4', 0.5, 0.84], ['A4', 0.5, 0.86], ['B4', 0.5, 0.88], ['D5', 1.0, 0.92], ['B4', 1.0, 0.86],
    ['G4', 1.0, 0.84], ['B4', 0.5, 0.88], ['D5', 0.5, 0.92], ['B4', 1.5, 0.88], [null, 0.5],
    ['A4', 0.5, 0.88], ['C5', 0.5, 0.9], ['E5', 1.0, 0.94], ['A5', 1.0, 0.98], ['G5', 0.5, 0.92], ['E5', 0.5, 0.9],
    ['F#5', 1.0, 0.94], ['D5', 0.5, 0.88], ['E5', 0.5, 0.9], ['F#5', 1.0, 0.94], ['D5', 1.0, 0.88],
    ['G5', 1.0, 0.96], ['F#5', 0.5, 0.9], ['E5', 0.5, 0.9], ['D5', 1.0, 0.9], ['B4', 1.0, 0.86],
    ['E5', 1.5, 0.94], ['D5', 0.5, 0.88], ['B4', 1.5, 0.88], [null, 0.5],

    // Section B — Mead Hall Stomp!
    ['E5', 0.5, 0.92], ['G5', 0.5, 0.96], ['C6', 1.0, 0.98], ['B5', 0.5, 0.92], ['G5', 0.5, 0.9], ['E5', 1.0, 0.9],
    ['D5', 0.5, 0.9], ['G5', 0.5, 0.94], ['B5', 1.0, 0.96], ['A5', 0.5, 0.92], ['G5', 0.5, 0.9], ['D5', 1.0, 0.88],
    ['F#5', 1.0, 0.94], ['A5', 0.5, 0.96], ['F#5', 0.5, 0.9], ['D5', 1.0, 0.9], ['F#5', 1.0, 0.92],
    ['E5', 1.5, 0.94], ['D5', 0.5, 0.88], ['C5', 1.0, 0.88], ['A4', 1.0, 0.86],
    ['C5', 0.5, 0.9], ['F5', 0.5, 0.94], ['A5', 1.0, 0.96], ['G5', 0.5, 0.92], ['F5', 0.5, 0.9], ['C5', 1.0, 0.88],
    ['D5', 0.5, 0.9], ['G5', 0.5, 0.94], ['B5', 1.0, 0.96], ['A5', 0.5, 0.92], ['G5', 0.5, 0.9], ['D5', 1.0, 0.88],
    ['E5', 1.0, 0.94], ['G5', 0.5, 0.94], ['E5', 0.5, 0.9], ['D5', 1.0, 0.9], ['B4', 1.0, 0.88],
    ['A4', 2.0, 0.96], ['E5', 1.0, 0.92], ['A4', 1.0, 0.9],
  ]);

  return {
    id: 'barbarianism',
    name: 'Barbarian Hall',
    zone: 'barbarian_village',
    unlockHint: 'Unlocked in Barbarian Village (Gunnarsgrunn)',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Rugged A-Dorian barbarian war-drums, low warrior brass horns, and fiery folk fiddle.',
    channels: [
      { voice: 'fiddle', pan: 0.14, gain: 0.96, notes: fiddleNotes },
      { voice: 'brass', pan: -0.14, gain: 0.86, notes: brassNotes },
      { voice: 'lute', pan: -0.28, gain: 0.8, notes: luteNotes },
      { voice: 'bass', pan: 0, gain: 0.9, notes: bassNotes },
    ],
    percussion: { pan: 0, gain: 0.96, hits },
  };
}

// ===========================================================================
// 12. SEA SHANTY ("River & Docks") — Joyful bouncy C-major sailor hornpipe!
// ===========================================================================
function buildSeaShanty(): MusicTrackData {
  const bpm = 118;
  const beatsPerBar = 4;
  const totalBeats = 64; // 16 bars (~32.54s)

  const chords: ReadonlyArray<readonly [string, string, readonly string[]]> = [
    // Section A: C -> F -> G7 -> C -> C -> F -> G7 -> C
    ['C2', 'G2', ['C4', 'E4', 'G4']],
    ['F2', 'C3', ['C4', 'F4', 'A4']],
    ['G2', 'D2', ['B3', 'D4', 'G4']],
    ['C2', 'G2', ['C4', 'E4', 'G4']],
    ['C2', 'G2', ['C4', 'E4', 'G4']],
    ['F2', 'C3', ['C4', 'F4', 'A4']],
    ['G2', 'D2', ['B3', 'F4', 'G4']],
    ['C2', 'G2', ['C4', 'E4', 'G4']],

    // Section B (Tavern Pier Chorus): Am -> F -> C -> G7 -> F -> C -> G7 -> C
    ['A1', 'E2', ['C4', 'E4', 'A4']],
    ['F2', 'C3', ['C4', 'F4', 'A4']],
    ['C2', 'G2', ['C4', 'E4', 'G4']],
    ['G2', 'D2', ['B3', 'D4', 'G4']],
    ['F2', 'C3', ['C4', 'F4', 'A4']],
    ['C2', 'G2', ['C4', 'E4', 'G4']],
    ['G2', 'D2', ['B3', 'F4', 'G4']],
    ['C2', 'G2', ['C4', 'E4', 'G4']],
  ];

  const accordionNotes: NoteEvent[] = [];
  const luteNotes: NoteEvent[] = [];
  const bassNotes: NoteEvent[] = [];
  const hits: PercussionEvent[] = [];

  chords.forEach(([b1, b2, chord], bar) => {
    const s = bar * 4;
    // Bouncy sea-shanty accordion oom-pah offbeats!
    accordionNotes.push(...shantyChords(s, chord, 0.62));
    // Crisp sailor lute strums
    luteNotes.push(...arpeggio(s, 4, [chord[0], chord[1], chord[2], chord[1]], 0.5, [0, 1, 2, 3], 0.6));

    // Jaunty hornpipe bassline (oom-pah-oom-pah!)
    bassNotes.push(
      { beat: s + 0, dur: 0.75, note: b1, vel: 0.84 },
      { beat: s + 1, dur: 0.75, note: b2, vel: 0.76 },
      { beat: s + 2, dur: 0.75, note: b1, vel: 0.84 },
      { beat: s + 3, dur: 0.75, note: b2, vel: 0.78 },
    );

    // Infectious deck-stomp sailor percussion!
    hits.push(
      { beat: s + 0, kind: 'frame_low', vel: 0.66 },
      { beat: s + 1, kind: 'snare', vel: 0.5 },
      { beat: s + 1, kind: 'tambourine', vel: 0.5 },
      { beat: s + 2, kind: 'frame_low', vel: 0.64 },
      { beat: s + 3, kind: 'snare', vel: 0.54 },
      { beat: s + 3, kind: 'tambourine', vel: 0.56 },
    );
    if (bar % 4 === 3) {
      hits.push({ beat: s + 3.5, kind: 'rim', vel: 0.56 });
    }
  });

  // Joyful whistling sailor flute/penny-whistle hornpipe melody!
  const fluteNotes: NoteEvent[] = melody(0, [
    // Section A
    ['G4', 0.5, 0.84], ['C5', 0.5, 0.88], ['E5', 0.5, 0.9], ['G5', 0.5, 0.94], ['E5', 0.5, 0.88], ['D5', 0.5, 0.86], ['C5', 1.0, 0.88],
    ['A4', 0.5, 0.86], ['C5', 0.5, 0.88], ['F5', 0.5, 0.92], ['A5', 0.5, 0.94], ['G5', 0.5, 0.9], ['F5', 0.5, 0.88], ['C5', 1.0, 0.86],
    ['B4', 0.5, 0.86], ['D5', 0.5, 0.88], ['G5', 0.5, 0.92], ['F5', 0.5, 0.88], ['E5', 0.5, 0.88], ['D5', 0.5, 0.86], ['B4', 1.0, 0.84],
    ['C5', 0.5, 0.88], ['D5', 0.5, 0.88], ['E5', 1.0, 0.92], ['C5', 1.5, 0.88], [null, 0.5],
    ['G5', 0.5, 0.94], ['E5', 0.5, 0.88], ['C5', 0.5, 0.86], ['E5', 0.5, 0.9], ['G5', 1.0, 0.94], ['E5', 1.0, 0.88],
    ['A5', 0.5, 0.94], ['F5', 0.5, 0.9], ['C5', 0.5, 0.86], ['F5', 0.5, 0.9], ['A5', 1.0, 0.94], ['F5', 1.0, 0.88],
    ['G5', 0.5, 0.92], ['F5', 0.5, 0.88], ['E5', 0.5, 0.88], ['D5', 0.5, 0.86], ['B4', 0.5, 0.86], ['C5', 0.5, 0.88], ['D5', 1.0, 0.9],
    ['C5', 2.0, 0.92], ['G4', 1.0, 0.84], ['B4', 0.5, 0.84], ['C5', 0.5, 0.86],

    // Section B — Bouncy Pier & Tavern Singalong!
    ['A5', 1.0, 0.94], ['E5', 0.5, 0.88], ['C5', 0.5, 0.86], ['E5', 0.5, 0.9], ['A5', 0.5, 0.94], ['G5', 1.0, 0.9],
    ['F5', 1.0, 0.92], ['C5', 0.5, 0.86], ['A4', 0.5, 0.84], ['C5', 0.5, 0.88], ['F5', 0.5, 0.92], ['E5', 1.0, 0.88],
    ['E5', 0.5, 0.9], ['G5', 0.5, 0.94], ['C6', 1.0, 0.96], ['G5', 0.5, 0.9], ['E5', 0.5, 0.88], ['C5', 1.0, 0.86],
    ['D5', 0.5, 0.88], ['F5', 0.5, 0.9], ['G5', 1.0, 0.94], ['D5', 1.5, 0.88], [null, 0.5],
    ['F5', 0.5, 0.9], ['A5', 0.5, 0.94], ['G5', 0.5, 0.92], ['F5', 0.5, 0.9], ['C5', 1.0, 0.86], ['F5', 1.0, 0.9],
    ['E5', 0.5, 0.9], ['G5', 0.5, 0.94], ['F5', 0.5, 0.9], ['E5', 0.5, 0.88], ['C5', 1.0, 0.86], ['E5', 1.0, 0.9],
    ['D5', 0.5, 0.88], ['E5', 0.5, 0.9], ['F5', 0.5, 0.92], ['D5', 0.5, 0.88], ['B4', 0.5, 0.86], ['D5', 0.5, 0.9], ['G5', 1.0, 0.94],
    ['C5', 2.5, 0.96], [null, 0.5], ['G4', 0.5, 0.84], ['B4', 0.5, 0.86],
  ], 0.86, 0.88);

  // Lively tavern fiddle joining in bright harmony & rhythmic kicks in Section B!
  const fiddleNotes: NoteEvent[] = [
    ...melody(16, [
      ['E5', 0.5, 0.7], ['C5', 0.5, 0.66], ['G4', 0.5, 0.64], ['C5', 0.5, 0.68], ['E5', 1.0, 0.72], ['C5', 1.0, 0.68],
      ['F5', 0.5, 0.72], ['C5', 0.5, 0.68], ['A4', 0.5, 0.64], ['C5', 0.5, 0.68], ['F5', 1.0, 0.72], ['C5', 1.0, 0.68],
      ['D5', 0.5, 0.7], ['B4', 0.5, 0.66], ['G4', 1.0, 0.66], ['G4', 0.5, 0.64], ['A4', 0.5, 0.68], ['B4', 1.0, 0.7],
      ['C5', 2.0, 0.72], ['E4', 1.0, 0.64], [null, 1.0],
    ], 0.7, 0.86),
    ...melody(32, [
      ['C5', 1.0, 0.76], ['A4', 0.5, 0.72], ['E4', 0.5, 0.7], ['A4', 0.5, 0.72], ['C5', 0.5, 0.76], ['E5', 1.0, 0.78],
      ['A4', 1.0, 0.74], ['F4', 0.5, 0.7], ['C4', 0.5, 0.68], ['F4', 0.5, 0.72], ['A4', 0.5, 0.74], ['C5', 1.0, 0.76],
      ['C5', 0.5, 0.76], ['E5', 0.5, 0.78], ['G5', 1.0, 0.82], ['E5', 0.5, 0.76], ['C5', 0.5, 0.74], ['G4', 1.0, 0.72],
      ['B4', 0.5, 0.74], ['D5', 0.5, 0.76], ['F5', 1.0, 0.78], ['B4', 1.5, 0.74], [null, 0.5],
      ['A4', 0.5, 0.74], ['C5', 0.5, 0.76], ['B4', 0.5, 0.74], ['A4', 0.5, 0.74], ['F4', 1.0, 0.72], ['A4', 1.0, 0.76],
      ['G4', 0.5, 0.74], ['C5', 0.5, 0.78], ['B4', 0.5, 0.76], ['G4', 0.5, 0.74], ['E4', 1.0, 0.72], ['G4', 1.0, 0.76],
      ['B4', 0.5, 0.74], ['C5', 0.5, 0.76], ['D5', 0.5, 0.78], ['B4', 0.5, 0.74], ['G4', 0.5, 0.72], ['B4', 0.5, 0.76], ['D5', 1.0, 0.78],
      ['E5', 2.5, 0.8], [null, 1.5],
    ], 0.76, 0.86),
  ];

  return {
    id: 'sea_shanty',
    name: 'River & Docks',
    zone: 'river_lum',
    unlockHint: 'Unlocked along River Lum, Fishing Piers & Docks',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Joyful bouncy C-major tavern accordion, whistling flute, and fiddle shanty for River Lum & Piers.',
    channels: [
      { voice: 'flute', pan: 0.16, gain: 0.94, notes: fluteNotes },
      { voice: 'accordion', pan: -0.24, gain: 0.84, notes: accordionNotes },
      { voice: 'fiddle', pan: 0.28, gain: 0.82, notes: fiddleNotes },
      { voice: 'lute', pan: -0.14, gain: 0.72, notes: luteNotes },
      { voice: 'bass', pan: 0, gain: 0.86, notes: bassNotes },
    ],
    percussion: { pan: 0.06, gain: 0.74, hits },
  };
}

// ===========================================================================
// 13. SWAMP SONG ("Misty Marsh") — Mysterious E-Phrygian woodwind & pizzicato
// ===========================================================================
function buildSwampSong(): MusicTrackData {
  const bpm = 84;
  const beatsPerBar = 4;
  const totalBeats = 64; // 16 bars (~45.71s)

  const progression: ReadonlyArray<readonly [string, readonly string[]]> = [
    ['E2', ['E2', 'B2', 'E3', 'G3']],
    ['E2', ['E2', 'C3', 'F3', 'A3']],
    ['E2', ['E2', 'B2', 'E3', 'G3']],
    ['B1', ['E2', 'B2', 'D#3', 'F#3']],
    ['A1', ['A2', 'E3', 'A3', 'C4']],
    ['E2', ['E2', 'B2', 'E3', 'G3']],
    ['F2', ['F2', 'C3', 'F3', 'A3']],
    ['B1', ['B2', 'F#3', 'A3', 'D#4']],

    ['C2', ['C3', 'G3', 'C4', 'E4']],
    ['A1', ['A2', 'E3', 'A3', 'C4']],
    ['B1', ['B2', 'F#3', 'B3', 'D#4']],
    ['E2', ['E2', 'B2', 'E3', 'G3']],
    ['F2', ['F2', 'C3', 'F3', 'A3']],
    ['D2', ['D2', 'A2', 'D3', 'F3']],
    ['B1', ['B2', 'E3', 'G3', 'D#4']],
    ['E2', ['E2', 'B2', 'E3', 'G3']],
  ];

  const pizzNotes: NoteEvent[] = [];
  const luteNotes: NoteEvent[] = [];
  const stringNotes: NoteEvent[] = [];
  const bassNotes: NoteEvent[] = [];
  const hits: PercussionEvent[] = [];

  progression.forEach(([root, chord], bar) => {
    const b = bar * 4;
    // Mysterious creeping dark pizzicato strings!
    pizzNotes.push(
      { beat: b + 0, dur: 0.4, note: chord[0], vel: 0.72 },
      { beat: b + 0.5, dur: 0.35, note: chord[2], vel: 0.52 },
      { beat: b + 1.5, dur: 0.35, note: chord[3], vel: 0.58 },
      { beat: b + 2.0, dur: 0.4, note: chord[1], vel: 0.64 },
      { beat: b + 3.0, dur: 0.35, note: chord[2], vel: 0.56 },
      { beat: b + 3.5, dur: 0.35, note: chord[3], vel: 0.48 },
    );

    luteNotes.push(...arpeggio(b, 4, chord, 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.54));
    stringNotes.push(...padChord(b, 4, [chord[1], chord[2], chord[3]], 0.44));

    bassNotes.push(
      { beat: b, dur: 3.0, note: root, vel: 0.74 },
      { beat: b + 3, dur: 0.9, note: chord[1], vel: 0.6 },
    );

    if (bar % 2 === 0) {
      hits.push({ beat: b + 0, kind: 'timpani', note: bar === 6 || bar === 12 ? 'F1' : 'E1', vel: 0.5 });
    } else {
      hits.push({ beat: b + 0, kind: 'frame_low', vel: 0.42 });
      hits.push({ beat: b + 2.5, kind: 'rim', vel: 0.3 });
    }
    if (bar >= 8) {
      hits.push({ beat: b + 2, kind: 'frame_high', vel: 0.3 });
    }
  });

  // Haunting hollow oboe/woodwind solo (E Phrygian flat-2nd F & raised D#!)
  const woodwindNotes: NoteEvent[] = melody(0, [
    ['E4', 1.5, 0.78], ['G4', 0.5, 0.8], ['B4', 1.5, 0.84], ['A4', 0.5, 0.76],
    ['F4', 2.0, 0.82], ['E4', 1.0, 0.74], [null, 1.0],
    ['G4', 1.0, 0.78], ['B4', 1.0, 0.84], ['C5', 1.5, 0.86], ['B4', 0.5, 0.8],
    ['A4', 1.0, 0.8], ['F#4', 1.0, 0.78], ['D#4', 1.5, 0.82], [null, 0.5],
    ['A4', 1.5, 0.82], ['C5', 0.5, 0.86], ['E5', 1.5, 0.88], ['D5', 0.5, 0.82],
    ['B4', 2.0, 0.82], ['G4', 1.5, 0.76], [null, 0.5],
    ['A4', 1.0, 0.82], ['F4', 1.0, 0.8], ['E4', 1.0, 0.76], ['F4', 1.0, 0.82],
    ['F#4', 1.5, 0.82], ['A4', 0.5, 0.84], ['D#4', 1.5, 0.84], [null, 0.5],

    ['G4', 1.5, 0.82], ['C5', 0.5, 0.86], ['E5', 1.5, 0.88], ['D5', 0.5, 0.82],
    ['C5', 1.5, 0.84], ['B4', 0.5, 0.8], ['A4', 1.5, 0.78], [null, 0.5],
    ['B4', 1.5, 0.86], ['D#5', 0.5, 0.88], ['F#4', 1.5, 0.82], ['A4', 0.5, 0.8],
    ['G4', 2.0, 0.82], ['E4', 1.5, 0.76], [null, 0.5],
    ['F4', 1.0, 0.82], ['A4', 1.0, 0.84], ['C5', 1.5, 0.86], ['B4', 0.5, 0.8],
    ['A4', 1.5, 0.82], ['F4', 0.5, 0.78], ['D4', 1.5, 0.76], [null, 0.5],
    ['E4', 1.0, 0.8], ['G4', 1.0, 0.82], ['F#4', 1.0, 0.84], ['D#4', 1.0, 0.86],
    ['E4', 3.0, 0.84], [null, 1.0],
  ]);

  const fluteEchoNotes: NoteEvent[] = [
    ...melody(6, [['E5', 1.0, 0.46], ['F5', 0.5, 0.48], ['E5', 0.5, 0.44]]),
    ...melody(14, [['B5', 1.0, 0.44], ['A5', 0.5, 0.42], ['F#5', 0.5, 0.4]]),
    ...melody(22, [['B5', 1.0, 0.48], ['G5', 1.0, 0.44]]),
    ...melody(30, [['F#5', 1.0, 0.48], ['D#5', 1.0, 0.46]]),
    ...melody(38, [['E5', 1.0, 0.5], ['C5', 1.0, 0.46]]),
    ...melody(46, [['G5', 1.0, 0.48], ['F5', 0.5, 0.5], ['E5', 0.5, 0.44]]),
    ...melody(61, [['B5', 1.5, 0.46], ['G5', 1.5, 0.4]]),
  ];

  const chimeNotes: NoteEvent[] = [
    { beat: 0, dur: 3.0, note: 'E4', vel: 0.48 },
    { beat: 12, dur: 3.0, note: 'B4', vel: 0.44 },
    { beat: 24, dur: 3.0, note: 'F4', vel: 0.46 },
    { beat: 32, dur: 3.0, note: 'G4', vel: 0.44 },
    { beat: 48, dur: 3.0, note: 'F4', vel: 0.48 },
    { beat: 60, dur: 3.5, note: 'E4', vel: 0.52 },
  ];

  return {
    id: 'swamp_song',
    name: 'Misty Marsh',
    zone: 'lumbridge_swamp',
    unlockHint: 'Unlocked in Lumbridge Swamp & Bog',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Mysterious E-Phrygian hollow oboe, dark pizzicato strings, fog flute echoes, and swamp bells.',
    channels: [
      { voice: 'woodwind', pan: -0.08, gain: 0.94, notes: woodwindNotes },
      { voice: 'pizzicato', pan: -0.24, gain: 0.86, notes: pizzNotes },
      { voice: 'lute', pan: 0.22, gain: 0.66, notes: luteNotes },
      { voice: 'flute', pan: 0.34, gain: 0.64, notes: fluteEchoNotes },
      { voice: 'strings', pan: 0, gain: 0.72, notes: stringNotes },
      { voice: 'chime', pan: 0.2, gain: 0.64, notes: chimeNotes },
      { voice: 'bass', pan: 0.04, gain: 0.82, notes: bassNotes },
    ],
    percussion: { pan: -0.05, gain: 0.54, hits },
  };
}

// ===========================================================================
// 14. BATTLE FANFARE ("Duel of Steel") — Tense D-minor percussion & horn combat
// ===========================================================================
function buildBattleFanfare(): MusicTrackData {
  const bpm = 134;
  const beatsPerBar = 4;
  const totalBeats = 80; // 20 bars (~35.82s): 4-bar war-drum build + 8-bar A + 8-bar B climax

  const chords: ReadonlyArray<
    readonly [string, string, readonly string[], readonly string[]]
  > = [
    // Intro War-Drum Tension (Bars 0-3)
    ['D2', 'D2', ['D4', 'F4', 'A4', 'F4'], ['D3', 'F3', 'A3']],
    ['D2', 'D2', ['D4', 'A4', 'F4', 'A4'], ['D3', 'F3', 'A3']],
    ['Bb1', 'Bb1', ['D4', 'F4', 'Bb4', 'F4'], ['Bb2', 'D3', 'F3']],
    ['A1', 'A1', ['E4', 'A4', 'C#5', 'A4'], ['A2', 'E3', 'C#4']],

    // Section A (Bars 4-11)
    ['D2', 'D2', ['D4', 'F4', 'A4', 'F4'], ['D3', 'F3', 'A3']],
    ['D2', 'D2', ['D4', 'A4', 'F4', 'A4'], ['D3', 'F3', 'A3']],
    ['Bb1', 'Bb1', ['D4', 'F4', 'Bb4', 'F4'], ['Bb2', 'D3', 'F3']],
    ['C2', 'C2', ['E4', 'G4', 'C5', 'G4'], ['C3', 'E3', 'G3']],
    ['D2', 'D2', ['D4', 'F4', 'A4', 'F4'], ['D3', 'F3', 'A3']],
    ['F2', 'F2', ['F4', 'A4', 'C5', 'A4'], ['F3', 'A3', 'C4']],
    ['G2', 'G1', ['G4', 'Bb4', 'D5', 'Bb4'], ['G3', 'Bb3', 'D4']],
    ['A2', 'A1', ['E4', 'A4', 'C#5', 'A4'], ['A2', 'E3', 'C#4']],

    // Section B (Bars 12-19 — Boss Climax!)
    ['Bb1', 'Bb1', ['F4', 'Bb4', 'D5', 'Bb4'], ['Bb2', 'F3', 'D4']],
    ['C2', 'C2', ['G4', 'C5', 'E5', 'C5'], ['C3', 'G3', 'E4']],
    ['D2', 'D2', ['A4', 'D5', 'F5', 'D5'], ['D3', 'A3', 'F4']],
    ['A1', 'A1', ['E4', 'A4', 'C5', 'A4'], ['A2', 'E3', 'C4']],
    ['G2', 'G1', ['G4', 'Bb4', 'D5', 'Bb4'], ['G3', 'Bb3', 'D4']],
    ['F2', 'F2', ['F4', 'A4', 'D5', 'A4'], ['F3', 'A3', 'D4']],
    ['Bb1', 'Bb1', ['D4', 'F4', 'Bb4', 'F4'], ['Bb2', 'D3', 'F3']],
    ['A1', 'A1', ['E4', 'A4', 'C#5', 'A4'], ['A2', 'E3', 'C#4']],
  ];

  const ostinatoNotes: NoteEvent[] = [];
  const pizzNotes: NoteEvent[] = [];
  const stringNotes: NoteEvent[] = [];
  const bassNotes: NoteEvent[] = [];
  const hits: PercussionEvent[] = [];

  chords.forEach(([bassRoot, timpaniPitch, highNotes, pad], bar) => {
    const b = bar * 4;
    ostinatoNotes.push(...ostinatoBar(b, pad[0], highNotes, bar >= 12 ? 0.72 : 0.64));
    stringNotes.push(...padChord(b, 4, pad, bar >= 12 ? 0.64 : bar >= 4 ? 0.52 : 0.44));

    // Urgent staccato pizzicato pulse
    for (let i = 0; i < 4; i++) {
      pizzNotes.push({ beat: b + i, dur: 0.32, note: highNotes[i % highNotes.length], vel: 0.56 });
    }

    bassNotes.push(
      { beat: b + 0, dur: 1.35, note: bassRoot, vel: 0.86 },
      { beat: b + 1.5, dur: 0.45, note: bassRoot, vel: 0.72 },
      { beat: b + 2, dur: 0.9, note: bassRoot, vel: 0.8 },
      { beat: b + 3, dur: 0.45, note: bassRoot, vel: 0.74 },
      { beat: b + 3.5, dur: 0.45, note: pad[0], vel: 0.7 },
    );

    // Heavy medieval combat percussion (timpani + war drum + snare!)
    hits.push(
      { beat: b + 0, kind: 'timpani', note: timpaniPitch, vel: 0.88 },
      { beat: b + 0, kind: 'war_drum', note: timpaniPitch, vel: 0.74 },
      { beat: b + 1, kind: 'snare', vel: 0.56 },
      { beat: b + 1.5, kind: 'frame_low', vel: 0.62 },
      { beat: b + 2, kind: 'timpani', note: timpaniPitch, vel: 0.76 },
      { beat: b + 2, kind: 'snare', vel: 0.64 },
      { beat: b + 3, kind: 'frame_low', vel: 0.66 },
      { beat: b + 3.5, kind: 'snare', vel: 0.58 },
    );

    if (bar === 3 || bar === 11 || bar === 19) {
      hits.push(
        { beat: b + 2.5, kind: 'timpani', note: 'A1', vel: 0.64 },
        { beat: b + 3.0, kind: 'timpani', note: 'A1', vel: 0.76 },
        { beat: b + 3.25, kind: 'snare', vel: 0.68 },
        { beat: b + 3.5, kind: 'timpani', note: 'A1', vel: 0.88 },
        { beat: b + 3.75, kind: 'timpani', note: 'A1', vel: 0.95 },
      );
    }
  });

  // Tense heroic D-minor horn lead melody
  const brassNotes: NoteEvent[] = melody(0, [
    // 4-bar dramatic horn warning calls
    ['D4', 1.5, 0.86], ['F4', 0.5, 0.84], ['A4', 2.0, 0.92],
    ['A4', 1.5, 0.9], ['G4', 0.5, 0.86], ['F4', 2.0, 0.86],
    ['Bb4', 1.5, 0.94], ['A4', 0.5, 0.88], ['G4', 1.0, 0.86], ['F4', 1.0, 0.86],
    ['E4', 1.5, 0.88], ['A4', 1.5, 0.92], ['C#5', 1.0, 0.94],

    // Section A
    ['D4', 1.0, 0.88], ['A4', 1.5, 0.92], ['G4', 0.5, 0.84], ['F4', 1.0, 0.86],
    ['A4', 1.5, 0.9], ['F4', 0.5, 0.82], ['D4', 1.5, 0.84], [null, 0.5],
    ['Bb4', 1.5, 0.92], ['A4', 0.5, 0.86], ['G4', 1.0, 0.84], ['F4', 1.0, 0.84],
    ['G4', 1.5, 0.88], ['A4', 0.5, 0.86], ['E4', 2.0, 0.86],
    ['D4', 1.0, 0.86], ['F4', 0.5, 0.84], ['A4', 0.5, 0.88], ['D5', 1.5, 0.95], ['C5', 0.5, 0.88],
    ['C5', 1.5, 0.92], ['A4', 0.5, 0.86], ['F4', 1.5, 0.86], ['A4', 0.5, 0.86],
    ['Bb4', 1.0, 0.9], ['A4', 0.5, 0.86], ['G4', 0.5, 0.84], ['G4', 1.0, 0.86], ['F4', 1.0, 0.84],
    ['E4', 1.5, 0.88], ['G4', 0.5, 0.88], ['A4', 1.5, 0.92], ['C#5', 0.5, 0.94],

    // Section B — Boss Climax
    ['D5', 1.5, 0.95], ['Bb4', 0.5, 0.88], ['F4', 1.0, 0.84], ['Bb4', 1.0, 0.88],
    ['E5', 1.5, 0.96], ['C5', 0.5, 0.88], ['G4', 1.0, 0.86], ['C5', 1.0, 0.88],
    ['F5', 1.5, 0.98], ['E5', 0.5, 0.9], ['D5', 1.0, 0.92], ['A4', 1.0, 0.88],
    ['E5', 1.5, 0.94], ['D5', 0.5, 0.88], ['C5', 1.0, 0.88], ['A4', 1.0, 0.86],
    ['Bb4', 1.0, 0.9], ['D5', 1.0, 0.94], ['G4', 1.0, 0.86], ['Bb4', 1.0, 0.88],
    ['A4', 1.5, 0.9], ['G4', 0.5, 0.86], ['F4', 1.0, 0.86], ['D4', 1.0, 0.84],
    ['Bb4', 1.0, 0.9], ['A4', 1.0, 0.88], ['G4', 1.0, 0.86], ['F4', 1.0, 0.86],
    ['E4', 1.0, 0.88], ['A4', 1.0, 0.92], ['C#5', 1.0, 0.96], ['A4', 0.5, 0.88], ['C#5', 0.5, 0.95],
  ]);

  const fluteNotes: NoteEvent[] = melody(48, [
    ['F5', 0.5, 0.65], ['D5', 0.5, 0.6], ['Bb4', 1.0, 0.6], ['D5', 1.0, 0.64], ['F5', 1.0, 0.68],
    ['G5', 0.5, 0.68], ['E5', 0.5, 0.62], ['C5', 1.0, 0.62], ['E5', 1.0, 0.66], ['G5', 1.0, 0.7],
    ['A5', 1.5, 0.72], ['G5', 0.5, 0.66], ['F5', 1.0, 0.68], ['D5', 1.0, 0.64],
    ['E5', 2.0, 0.68], ['C5', 1.0, 0.64], ['A4', 1.0, 0.6],
    ['G5', 1.0, 0.7], ['F5', 1.0, 0.66], ['D5', 1.0, 0.64], ['Bb4', 1.0, 0.62],
    ['F5', 1.5, 0.68], ['E5', 0.5, 0.64], ['D5', 2.0, 0.66],
    ['D5', 1.0, 0.66], ['F5', 1.0, 0.68], ['D5', 1.0, 0.64], ['Bb4', 1.0, 0.62],
    ['A4', 1.0, 0.66], ['C#5', 1.0, 0.7], ['E5', 1.5, 0.74], [null, 0.5],
  ]);

  return {
    id: 'battle_fanfare',
    name: 'Duel of Steel',
    zone: 'combat',
    unlockHint: 'Unlocked during Combat, Boss Fights & Duels',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Tense D-minor medieval combat & boss theme with war drums, snare march, brass horns, and string ostinato.',
    channels: [
      { voice: 'brass', pan: 0.08, gain: 0.94, notes: brassNotes },
      { voice: 'harpsichord', pan: -0.25, gain: 0.74, notes: ostinatoNotes },
      { voice: 'pizzicato', pan: 0.22, gain: 0.56, notes: pizzNotes },
      { voice: 'strings', pan: 0, gain: 0.82, notes: stringNotes },
      { voice: 'flute', pan: 0.24, gain: 0.58, notes: fluteNotes },
      { voice: 'bass', pan: -0.05, gain: 0.9, notes: bassNotes },
    ],
    percussion: { pan: 0, gain: 0.95, hits },
  };
}

// ===========================================================================
// 15. FANFARE ("White Knights of Falador") — Regal G-major French horn, strings & harp
// ===========================================================================
function buildFanfare(): MusicTrackData {
  const bpm = 110;
  const beatsPerBar = 4;
  const totalBeats = 64; // 16 bars (~34.91s)

  const chords: ReadonlyArray<readonly [string, string, readonly string[]]> = [
    // Section A (Falador White Knights' Courtyard): G -> D/F# -> Em -> Bm -> C -> G/B -> Am7 -> D7
    ['G2', 'D2', ['G3', 'B3', 'D4', 'G4']],
    ['F#2', 'D2', ['D3', 'A3', 'D4', 'F#4']],
    ['E2', 'B1', ['E3', 'G3', 'B3', 'E4']],
    ['B1', 'F#2', ['D3', 'F#3', 'B3', 'D4']],
    ['C2', 'G2', ['C3', 'G3', 'C4', 'E4']],
    ['B1', 'G2', ['D3', 'G3', 'B3', 'D4']],
    ['A1', 'E2', ['C3', 'E3', 'A3', 'C4']],
    ['D2', 'A1', ['D3', 'F#3', 'A3', 'C4']],

    // Section B (Royal Parade & Mixolydian Lift): Em -> C -> G -> D -> F (bVII!) -> C -> D7 -> G
    ['E2', 'B1', ['E3', 'G3', 'B3', 'E4']],
    ['C2', 'G2', ['C3', 'G3', 'C4', 'E4']],
    ['G2', 'D2', ['G3', 'B3', 'D4', 'G4']],
    ['D2', 'A1', ['D3', 'A3', 'D4', 'F#4']],
    ['F2', 'C3', ['C3', 'F3', 'A3', 'C4']],
    ['C2', 'G2', ['C3', 'G3', 'C4', 'E4']],
    ['D2', 'A1', ['D3', 'F#3', 'A3', 'C4']],
    ['G2', 'D2', ['G3', 'B3', 'D4', 'G4']],
  ];

  const harpNotes: NoteEvent[] = [];
  const stringNotes: NoteEvent[] = [];
  const bassNotes: NoteEvent[] = [];
  const chimeNotes: NoteEvent[] = [];
  const hits: PercussionEvent[] = [];

  chords.forEach(([b1, b2, chord], bar) => {
    const s = bar * 4;
    // Sparkling white-limestone castle harp broken chords
    harpNotes.push(...arpeggio(s, 4, chord, 0.5, [0, 1, 2, 3, 2, 1, 3, 2], 0.72));

    // Bright uplifting Asgarnian court string ensemble
    stringNotes.push(...padChord(s, 4, [chord[0], chord[1], chord[2]], bar >= 8 ? 0.64 : 0.56));

    // Stately marching royal cello bass
    bassNotes.push(
      { beat: s + 0, dur: 1.8, note: b1, vel: 0.84 },
      { beat: s + 2, dur: 1.4, note: b2, vel: 0.74 },
      { beat: s + 3.5, dur: 0.45, note: b1, vel: 0.68 },
    );

    if (bar % 4 === 0 || bar === 12 || bar === 15) {
      chimeNotes.push({ beat: s, dur: 2.2, note: chord[3], vel: 0.68 });
    }
    if (bar === 15) {
      chimeNotes.push({ beat: s + 0.25, dur: 2.5, note: 'B5', vel: 0.58 });
    }

    // Ceremonial White Knight parade percussion
    hits.push(
      { beat: s + 0, kind: 'timpani', note: b1, vel: bar % 4 === 0 ? 0.84 : 0.7 },
      { beat: s + 1, kind: 'snare', vel: 0.44 },
      { beat: s + 2, kind: 'frame_low', vel: 0.54 },
      { beat: s + 3, kind: 'snare', vel: 0.52 },
    );
    if (bar >= 8) {
      hits.push(
        { beat: s + 1, kind: 'tambourine', vel: 0.44 },
        { beat: s + 3, kind: 'tambourine', vel: 0.48 },
      );
      if (bar % 2 === 0) {
        hits.push({ beat: s + 2.5, kind: 'triangle_bell', note: 'G6', vel: 0.36 });
      }
    }
    if (bar === 7 || bar === 14) {
      hits.push(
        { beat: s + 2.5, kind: 'snare', vel: 0.52 },
        { beat: s + 3.0, kind: 'timpani', note: 'D2', vel: 0.76 },
        { beat: s + 3.25, kind: 'snare', vel: 0.62 },
        { beat: s + 3.5, kind: 'timpani', note: 'D2', vel: 0.86 },
        { beat: s + 3.75, kind: 'snare', vel: 0.72 },
      );
    }
  });

  // Heroic gleaming G-major Falador French horn fanfare melody!
  const brassNotes: NoteEvent[] = melody(0, [
    // Section A
    ['G4', 0.5, 0.86], ['B4', 0.5, 0.88], ['D5', 1.5, 0.94], ['G5', 0.5, 0.98], ['D5', 1.0, 0.9],
    ['F#5', 1.5, 0.92], ['E5', 0.5, 0.86], ['D5', 1.5, 0.88], ['A4', 0.5, 0.82],
    ['B4', 1.0, 0.88], ['E5', 1.0, 0.92], ['G5', 1.5, 0.96], ['F#5', 0.5, 0.9],
    ['D5', 2.0, 0.9], ['B4', 1.5, 0.84], [null, 0.5],
    ['C5', 1.0, 0.88], ['E5', 1.0, 0.92], ['G5', 1.5, 0.96], ['E5', 0.5, 0.88],
    ['D5', 1.5, 0.92], ['B4', 0.5, 0.86], ['G4', 1.5, 0.86], ['B4', 0.5, 0.86],
    ['C5', 1.0, 0.9], ['E5', 0.5, 0.92], ['D5', 0.5, 0.88], ['C5', 1.0, 0.88], ['B4', 1.0, 0.86],
    ['A4', 1.5, 0.9], ['B4', 0.5, 0.9], ['D5', 1.5, 0.94], [null, 0.5],

    // Section B — White Knights' Castle Banner Triumph!
    ['G5', 1.5, 0.96], ['F#5', 0.5, 0.9], ['E5', 1.0, 0.9], ['B4', 1.0, 0.86],
    ['E5', 1.5, 0.94], ['D5', 0.5, 0.88], ['C5', 1.0, 0.88], ['E5', 1.0, 0.9],
    ['D5', 1.0, 0.9], ['G5', 1.0, 0.96], ['B5', 1.5, 0.98], ['A5', 0.5, 0.92],
    ['A5', 2.0, 0.94], ['F#5', 1.5, 0.88], [null, 0.5],
    ['A5', 1.5, 0.98], ['F5', 0.5, 0.92], ['C5', 1.0, 0.9], ['F5', 1.0, 0.92],
    ['G5', 1.5, 0.96], ['E5', 0.5, 0.9], ['C5', 1.0, 0.88], ['E5', 1.0, 0.9],
    ['F#5', 1.0, 0.94], ['D5', 0.5, 0.88], ['E5', 0.5, 0.9], ['F#5', 1.0, 0.94], ['A5', 1.0, 0.98],
    ['G5', 2.5, 0.98], ['D5', 0.5, 0.86], ['B4', 0.5, 0.84], ['D5', 0.5, 0.88],
  ]);

  // Bright silver flute descant echoing the horn in phrases 2 & 4
  const fluteNotes: NoteEvent[] = [
    ...melody(16, [
      ['E5', 1.0, 0.7], ['G5', 1.0, 0.74], ['C6', 1.5, 0.76], ['G5', 0.5, 0.7],
      ['B5', 1.5, 0.74], ['G5', 0.5, 0.7], ['D5', 2.0, 0.68],
      ['E5', 1.0, 0.72], ['A5', 1.0, 0.76], ['G5', 1.0, 0.72], ['E5', 1.0, 0.7],
      ['F#5', 1.5, 0.74], ['G5', 0.5, 0.74], ['A5', 1.5, 0.78], [null, 0.5],
    ]),
    ...melody(48, [
      ['C6', 1.5, 0.78], ['A5', 0.5, 0.74], ['F5', 1.0, 0.72], ['A5', 1.0, 0.76],
      ['G5', 1.5, 0.76], ['E5', 0.5, 0.72], ['C5', 2.0, 0.7],
      ['A5', 1.0, 0.76], ['F#5', 1.0, 0.74], ['D5', 1.0, 0.72], ['F#5', 1.0, 0.78],
      ['G5', 2.5, 0.82], [null, 1.5],
    ]),
  ];

  return {
    id: 'fanfare',
    name: 'White Knights of Falador',
    zone: 'falador',
    unlockHint: 'Unlocked in Falador, Taverley & Burthorpe',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Regal G-major medieval French horn fanfare, bright orchestral strings, and sparkling harp for Falador & Asgarnia.',
    channels: [
      { voice: 'brass', pan: 0.06, gain: 0.94, notes: brassNotes },
      { voice: 'harp', pan: -0.26, gain: 0.88, notes: harpNotes },
      { voice: 'strings', pan: 0, gain: 0.86, notes: stringNotes },
      { voice: 'flute', pan: 0.24, gain: 0.76, notes: fluteNotes },
      { voice: 'chime', pan: 0.16, gain: 0.74, notes: chimeNotes },
      { voice: 'bass', pan: -0.05, gain: 0.86, notes: bassNotes },
    ],
    percussion: { pan: 0, gain: 0.76, hits },
  };
}

// ===========================================================================
// 16. CAMELOT ("Knights of Kandarin") — Sweeping F-major 3/4 Arthurian harp & lute
// ===========================================================================
function buildCamelot(): MusicTrackData {
  const bpm = 108;
  const beatsPerBar = 3; // Sweeping noble 3/4 Arthurian ballad
  const totalBeats = 72; // 24 bars (~40.00s)

  const progression: ReadonlyArray<readonly [string, readonly string[]]> = [
    // Section A (Camelot & Catherby): F -> C/E -> Dm -> Am -> Bb -> F/A -> Gm7 -> C7
    ['F2', ['F3', 'A3', 'C4', 'F4']],
    ['E2', ['E3', 'G3', 'C4', 'E4']],
    ['D2', ['D3', 'F3', 'A3', 'D4']],
    ['A1', ['E3', 'A3', 'C4', 'E4']],
    ['Bb1', ['D3', 'F3', 'Bb3', 'D4']],
    ['A1', ['C3', 'F3', 'A3', 'C4']],
    ['G2', ['G3', 'Bb3', 'D4', 'F4']],
    ['C2', ['E3', 'G3', 'Bb3', 'C4']],

    // Section A' (Ardougne & Yanille): F -> C/E -> Dm -> Bb -> F/C -> C7 -> F -> F
    ['F2', ['F3', 'A3', 'C4', 'F4']],
    ['E2', ['E3', 'G3', 'C4', 'E4']],
    ['D2', ['D3', 'F3', 'A3', 'D4']],
    ['Bb1', ['D3', 'F3', 'Bb3', 'D4']],
    ['C2', ['F3', 'A3', 'C4', 'F4']],
    ['C2', ['E3', 'G3', 'Bb3', 'C4']],
    ['F2', ['F3', 'A3', 'C4', 'F4']],
    ['F2', ['F3', 'A3', 'C4', 'A4']],

    // Section B (Prifddinas & Tree Gnome Stronghold — enchanted Mixolydian Eb lift!):
    // Dm -> Am -> Bb -> F -> Eb -> Bb -> Gm7 -> C7
    ['D2', ['D3', 'F3', 'A3', 'D4']],
    ['A1', ['E3', 'A3', 'C4', 'E4']],
    ['Bb1', ['D3', 'F3', 'Bb3', 'D4']],
    ['F2', ['F3', 'A3', 'C4', 'F4']],
    ['Eb2', ['Eb3', 'G3', 'Bb3', 'Eb4']],
    ['Bb1', ['D3', 'F3', 'Bb3', 'D4']],
    ['G2', ['G3', 'Bb3', 'D4', 'F4']],
    ['C2', ['E3', 'G3', 'Bb3', 'C4']],
  ];

  const harpNotes: NoteEvent[] = [];
  const luteNotes: NoteEvent[] = [];
  const stringNotes: NoteEvent[] = [];
  const bassNotes: NoteEvent[] = [];
  const chimeNotes: NoteEvent[] = [];
  const hits: PercussionEvent[] = [];

  progression.forEach(([root, chord], bar) => {
    const s = bar * 3;
    // Sweeping Arthurian Celtic harp 6-note arpeggio waves
    harpNotes.push(...arpeggio(s, 3, chord, 0.5, [0, 1, 2, 3, 2, 1], 0.7));

    // Warm pastoral troubadour lute harmony
    luteNotes.push(
      { beat: s + 0, dur: 1.1, note: chord[0], vel: 0.62 },
      { beat: s + 1, dur: 0.9, note: chord[2], vel: 0.52 },
      { beat: s + 2, dur: 0.9, note: chord[3], vel: 0.56 },
    );

    // Warm sweeping Kandarin strings swelling gracefully
    stringNotes.push(
      ...padChord(s, 3, [chord[0], chord[1], chord[2]], bar >= 16 ? 0.58 : bar >= 8 ? 0.52 : 0.44),
    );

    bassNotes.push(
      { beat: s, dur: 2.0, note: root, vel: 0.74 },
      { beat: s + 2, dur: 0.9, note: chord[0], vel: 0.58 },
    );

    if (bar === 0 || bar === 8 || bar === 16 || bar === 20) {
      chimeNotes.push({ beat: s, dur: 2.6, note: chord[3], vel: 0.54 });
    }

    if (bar >= 8) {
      hits.push({ beat: s, kind: bar % 4 === 0 ? 'timpani' : 'frame_low', note: root, vel: 0.44 });
      hits.push({ beat: s + 1, kind: 'shaker', vel: 0.3 });
      hits.push({ beat: s + 2, kind: bar % 2 === 1 ? 'tambourine' : 'shaker', vel: 0.36 });
    }
  });

  // Soaring lyrical Arthurian flute theme
  const fluteNotes: NoteEvent[] = melody(0, [
    // Section A
    ['C5', 1.5, 0.84], ['F5', 0.5, 0.88], ['A5', 1.0, 0.92],
    ['G5', 1.5, 0.88], ['E5', 0.5, 0.84], ['C5', 1.0, 0.82],
    ['D5', 1.5, 0.86], ['F5', 0.5, 0.88], ['A4', 1.0, 0.8],
    ['C5', 2.0, 0.84], ['A4', 1.0, 0.78],
    ['Bb4', 1.0, 0.84], ['D5', 1.0, 0.88], ['F5', 1.0, 0.92],
    ['C5', 1.5, 0.86], ['A4', 0.5, 0.8], ['F4', 1.0, 0.78],
    ['G4', 1.0, 0.8], ['Bb4', 1.0, 0.84], ['D5', 1.0, 0.88],
    ['C5', 2.0, 0.86], ['G4', 1.0, 0.78],

    // Section A'
    ['C5', 1.5, 0.86], ['F5', 0.5, 0.9], ['A5', 1.0, 0.94],
    ['Bb5', 1.5, 0.94], ['A5', 0.5, 0.9], ['G5', 1.0, 0.88],
    ['A5', 1.5, 0.92], ['F5', 0.5, 0.88], ['D5', 1.0, 0.84],
    ['D5', 1.0, 0.84], ['F5', 1.0, 0.88], ['Bb5', 1.0, 0.94],
    ['A5', 1.5, 0.92], ['F5', 0.5, 0.88], ['C5', 1.0, 0.84],
    ['G5', 1.0, 0.88], ['F5', 0.5, 0.86], ['E5', 0.5, 0.84], ['G5', 1.0, 0.88],
    ['F5', 2.5, 0.92], [null, 0.5],
    ['C5', 1.0, 0.82], ['D5', 1.0, 0.84], ['E5', 1.0, 0.86],

    // Section B — Enchanted Prifddinas & Gnome Glades
    ['F5', 1.5, 0.9], ['E5', 0.5, 0.86], ['D5', 1.0, 0.84],
    ['E5', 1.5, 0.88], ['C5', 0.5, 0.84], ['A4', 1.0, 0.8],
    ['Bb4', 1.0, 0.84], ['D5', 1.0, 0.88], ['F5', 1.0, 0.92],
    ['C5', 2.0, 0.88], ['A4', 1.0, 0.82],
    ['G5', 1.5, 0.94], ['F5', 0.5, 0.9], ['Eb5', 1.0, 0.88],
    ['D5', 1.5, 0.9], ['Bb4', 0.5, 0.84], ['F4', 1.0, 0.8],
    ['G4', 1.0, 0.82], ['Bb4', 1.0, 0.86], ['D5', 1.0, 0.9],
    ['E5', 1.5, 0.88], ['D5', 0.5, 0.84], ['C5', 1.0, 0.84],
  ]);

  // Gentle elven baroque oboe harmony in Section B
  const oboeNotes: NoteEvent[] = melody(48, [
    ['A4', 1.5, 0.66], ['G4', 0.5, 0.62], ['F4', 1.0, 0.62],
    ['A4', 1.5, 0.66], ['G4', 0.5, 0.62], ['E4', 1.0, 0.6],
    ['F4', 1.0, 0.64], ['Bb4', 1.0, 0.68], ['D5', 1.0, 0.7],
    ['A4', 2.0, 0.66], ['F4', 1.0, 0.62],
    ['Bb4', 1.5, 0.7], ['G4', 0.5, 0.66], ['Eb4', 1.0, 0.64],
    ['F4', 1.5, 0.68], ['D4', 0.5, 0.62], ['Bb4', 1.0, 0.68],
    ['Bb4', 1.0, 0.68], ['G4', 1.0, 0.66], ['F4', 1.0, 0.64],
    ['G4', 1.5, 0.68], ['F4', 0.5, 0.64], ['E4', 1.0, 0.64],
  ]);

  return {
    id: 'camelot',
    name: 'Knights of Kandarin',
    zone: 'camelot',
    unlockHint: 'Unlocked in Camelot, Catherby, Ardougne, Yanille & Prifddinas',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Sweeping F-major 3/4 Arthurian Celtic harp, pastoral lute, soaring flute, and warm strings for Kandarin & Tirannwn.',
    channels: [
      { voice: 'harp', pan: -0.26, gain: 0.92, notes: harpNotes },
      { voice: 'flute', pan: 0.14, gain: 0.96, notes: fluteNotes },
      { voice: 'lute', pan: 0.28, gain: 0.78, notes: luteNotes },
      { voice: 'strings', pan: 0, gain: 0.84, notes: stringNotes },
      { voice: 'woodwind', pan: -0.16, gain: 0.68, notes: oboeNotes },
      { voice: 'chime', pan: 0.2, gain: 0.6, notes: chimeNotes },
      { voice: 'bass', pan: -0.04, gain: 0.82, notes: bassNotes },
    ],
    percussion: { pan: 0.06, gain: 0.48, hits },
  };
}

// ===========================================================================
// 17. MORYTANIA ("Shadows of Canifis") — Haunting F#-minor pipe organ & dark violin
// ===========================================================================
function buildMorytania(): MusicTrackData {
  const bpm = 88;
  const beatsPerBar = 4;
  const totalBeats = 64; // 16 bars (~43.64s)

  const progression: ReadonlyArray<readonly [string, readonly string[], readonly string[]]> = [
    // [bassRoot, organChord, pizzChord]
    // Section A (Canifis & Slayer Tower): F#m -> C#7/F# -> F#m -> Bm -> D -> A -> G#dim7 -> C#7
    ['F#1', ['F#2', 'C#3', 'A3'], ['F#3', 'A3', 'C#4', 'F#4']],
    ['F#1', ['F#2', 'C#3', 'E#3', 'G#3'], ['G#3', 'B3', 'C#4', 'E#4']],
    ['F#1', ['F#2', 'C#3', 'A3'], ['F#3', 'A3', 'C#4', 'F#4']],
    ['B1', ['B2', 'F#3', 'D4'], ['B3', 'D4', 'F#4', 'B4']],
    ['D2', ['D3', 'A3', 'F#4'], ['D3', 'F#3', 'A3', 'D4']],
    ['A1', ['A2', 'E3', 'C#4'], ['A3', 'C#4', 'E4', 'A4']],
    ['G#1', ['G#2', 'D3', 'E#3', 'B3'], ['G#3', 'B3', 'D4', 'E#4']],
    ['C#2', ['C#3', 'G#3', 'E#4'], ['C#3', 'E#3', 'G#3', 'C#4']],

    // Section B (Port Phasmatys Ectofuntus & Barrows): Bm -> F#m -> D -> C#7 -> G (Neapolitan!) -> F#m/C# -> C#7 -> F#m
    ['B1', ['B2', 'F#3', 'D4'], ['B3', 'D4', 'F#4', 'B4']],
    ['F#1', ['F#2', 'C#3', 'A3'], ['F#3', 'A3', 'C#4', 'F#4']],
    ['D2', ['D3', 'A3', 'F#4'], ['D3', 'F#3', 'A3', 'D4']],
    ['C#2', ['C#3', 'G#3', 'E#4'], ['C#3', 'E#3', 'G#3', 'C#4']],
    ['G1', ['G2', 'D3', 'B3'], ['G3', 'B3', 'D4', 'G4']],
    ['C#2', ['C#3', 'F#3', 'A3'], ['F#3', 'A3', 'C#4', 'F#4']],
    ['C#2', ['C#3', 'G#3', 'B3', 'E#4'], ['C#3', 'E#3', 'G#3', 'B3']],
    ['F#1', ['F#2', 'C#3', 'F#3', 'A3'], ['F#3', 'A3', 'C#4', 'F#4']],
  ];

  const organNotes: NoteEvent[] = [];
  const pizzNotes: NoteEvent[] = [];
  const choirNotes: NoteEvent[] = [];
  const bassNotes: NoteEvent[] = [];
  const chimeNotes: NoteEvent[] = [];
  const hits: PercussionEvent[] = [];

  progression.forEach(([root, organChord, pizzChord], bar) => {
    const b = bar * 4;
    // Deep gothic cathedral church pipe organ chords
    organNotes.push(...padChord(b, 4, organChord, bar >= 8 ? 0.66 : 0.56));

    // Creeping nocturnal werewolf-prowl pizzicato strings
    pizzNotes.push(
      { beat: b + 0.0, dur: 0.35, note: pizzChord[0], vel: 0.72 },
      { beat: b + 0.5, dur: 0.3, note: pizzChord[2], vel: 0.54 },
      { beat: b + 1.0, dur: 0.35, note: pizzChord[1], vel: 0.62 },
      { beat: b + 1.5, dur: 0.3, note: pizzChord[3], vel: 0.58 },
      { beat: b + 2.0, dur: 0.35, note: pizzChord[0], vel: 0.68 },
      { beat: b + 2.5, dur: 0.3, note: pizzChord[2], vel: 0.56 },
      { beat: b + 3.0, dur: 0.35, note: pizzChord[1], vel: 0.62 },
      { beat: b + 3.5, dur: 0.3, note: pizzChord[3], vel: 0.54 },
    );

    if (bar >= 8) {
      choirNotes.push(...padChord(b, 4, [pizzChord[0], pizzChord[1], pizzChord[2]], 0.52));
    }

    bassNotes.push(
      { beat: b, dur: 3.0, note: root, vel: 0.8 },
      { beat: b + 3, dur: 0.9, note: organChord[1], vel: 0.64 },
    );

    if (bar === 0 || bar === 6 || bar === 8 || bar === 12 || bar === 15) {
      chimeNotes.push({ beat: b, dur: 3.2, note: pizzChord[0], vel: 0.58 });
    }

    // Sparse funereal Barrows drum & bell pulse
    hits.push({ beat: b + 0, kind: 'timpani', note: root, vel: bar % 2 === 0 ? 0.62 : 0.48 });
    hits.push({ beat: b + 2, kind: 'frame_low', vel: 0.44 });
    if (bar % 2 === 1) {
      hits.push({ beat: b + 3.5, kind: 'rim', vel: 0.34 });
    }
  });

  // Haunting mournful dark solo violin (fiddle) in F# Harmonic Minor!
  const violinNotes: NoteEvent[] = melody(0, [
    // Section A
    ['F#4', 1.5, 0.82], ['A4', 0.5, 0.86], ['C#5', 1.5, 0.9], ['A4', 0.5, 0.82],
    ['G#4', 1.5, 0.86], ['E#4', 0.5, 0.84], ['C#4', 1.5, 0.8], [null, 0.5],
    ['F#4', 1.0, 0.82], ['A4', 1.0, 0.86], ['C#5', 1.0, 0.9], ['F#5', 1.0, 0.94],
    ['D5', 2.0, 0.92], ['B4', 1.5, 0.84], [null, 0.5],
    ['D5', 1.5, 0.9], ['C#5', 0.5, 0.86], ['A4', 1.0, 0.84], ['F#4', 1.0, 0.8],
    ['E4', 1.0, 0.82], ['A4', 1.0, 0.86], ['C#5', 1.5, 0.9], ['A4', 0.5, 0.84],
    ['B4', 1.0, 0.88], ['G#4', 1.0, 0.86], ['E#4', 1.0, 0.86], ['D4', 1.0, 0.84],
    ['C#4', 2.5, 0.86], [null, 0.5], ['E#4', 0.5, 0.82], ['G#4', 0.5, 0.86],

    // Section B — Barrows Mounds & Darkmeyer Lament
    ['D5', 1.5, 0.92], ['C#5', 0.5, 0.88], ['B4', 1.0, 0.86], ['F#4', 1.0, 0.82],
    ['C#5', 1.5, 0.92], ['B4', 0.5, 0.86], ['A4', 1.5, 0.86], [null, 0.5],
    ['F#5', 1.5, 0.94], ['E5', 0.5, 0.88], ['D5', 1.0, 0.88], ['A4', 1.0, 0.84],
    ['G#4', 1.5, 0.88], ['B4', 0.5, 0.9], ['E#4', 2.0, 0.88],
    ['G4', 1.5, 0.9], ['B4', 0.5, 0.92], ['D5', 1.5, 0.94], ['B4', 0.5, 0.86],
    ['A4', 1.5, 0.88], ['C#5', 0.5, 0.9], ['F#4', 2.0, 0.86],
    ['G#4', 1.0, 0.88], ['B4', 1.0, 0.9], ['E#4', 1.0, 0.88], ['G#4', 1.0, 0.9],
    ['F#4', 3.0, 0.9], [null, 1.0],
  ]);

  return {
    id: 'morytania',
    name: 'Shadows of Canifis',
    zone: 'morytania',
    unlockHint: 'Unlocked in Morytania, Canifis, Port Phasmatys & Barrows',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Haunting F#-minor gothic church pipe organ, dark solo violin, creeping pizzicato, and Barrows chimes for Morytania.',
    channels: [
      { voice: 'organ', pan: -0.06, gain: 0.84, notes: organNotes },
      { voice: 'fiddle', pan: 0.14, gain: 0.92, notes: violinNotes },
      { voice: 'pizzicato', pan: -0.24, gain: 0.78, notes: pizzNotes },
      { voice: 'choir', pan: 0, gain: 0.64, notes: choirNotes },
      { voice: 'chime', pan: 0.26, gain: 0.7, notes: chimeNotes },
      { voice: 'bass', pan: -0.04, gain: 0.86, notes: bassNotes },
    ],
    percussion: { pan: 0, gain: 0.56, hits },
  };
}

// ===========================================================================
// 18. WILDERNESS DREAD ("Deep Wilderness") — Ominous C-Phrygian war drums & brass
// ===========================================================================
function buildWildernessDread(): MusicTrackData {
  const bpm = 96;
  const beatsPerBar = 4;
  const totalBeats = 64; // 16 bars (~40.00s)

  const chords: ReadonlyArray<readonly [string, string, readonly string[], readonly string[]]> = [
    // [bassRoot, drumPitch, brassDrone, darkStrings]
    // Section A (Wilderness Ditch -> Chaos Temple): Cm -> Db/C -> Cm -> G7/C -> Fm -> Cm -> Db -> G7
    ['C2', 'C2', ['C3', 'G3'], ['C3', 'Eb3', 'G3']],
    ['C2', 'C2', ['C3', 'Db3'], ['Db3', 'F3', 'Ab3']],
    ['C2', 'C2', ['C3', 'G3'], ['C3', 'Eb3', 'G3']],
    ['G1', 'G1', ['G2', 'D3'], ['B2', 'D3', 'G3']],
    ['F1', 'F1', ['F2', 'C3'], ['C3', 'F3', 'Ab3']],
    ['C2', 'C2', ['C3', 'G3'], ['C3', 'Eb3', 'G3']],
    ['Db2', 'Db2', ['Db3', 'Ab3'], ['Db3', 'F3', 'Ab3']],
    ['G1', 'G1', ['G2', 'D3'], ['B2', 'D3', 'F3', 'G3']],

    // Section B (Lava Maze & Crandor Doom): Ab -> Db -> Cm -> G7 -> Gbdim7 -> Fm -> Db/G7 -> Cm
    ['Ab1', 'Ab1', ['Ab2', 'Eb3'], ['C3', 'Eb3', 'Ab3']],
    ['Db2', 'Db2', ['Db3', 'Ab3'], ['Db3', 'F3', 'Ab3']],
    ['C2', 'C2', ['C3', 'G3'], ['C3', 'Eb3', 'G3']],
    ['G1', 'G1', ['G2', 'D3'], ['B2', 'D3', 'G3']],
    ['Gb1', 'Gb1', ['Gb2', 'C3'], ['C3', 'Eb3', 'Gb3']],
    ['F1', 'F1', ['F2', 'C3'], ['C3', 'F3', 'Ab3']],
    ['G1', 'G1', ['Db3', 'G3'], ['B2', 'F3', 'Ab3']],
    ['C2', 'C2', ['C3', 'G3'], ['C3', 'Eb3', 'G3']],
  ];

  const brassDroneNotes: NoteEvent[] = [];
  const stringNotes: NoteEvent[] = [];
  const pizzNotes: NoteEvent[] = [];
  const bassNotes: NoteEvent[] = [];
  const hits: PercussionEvent[] = [];

  chords.forEach(([root, drumPitch, drone, pad], bar) => {
    const b = bar * 4;
    // Ominous brooding low brass fifth/semitone drones
    brassDroneNotes.push(...padChord(b, 3.8, drone, bar >= 8 ? 0.72 : 0.64));

    // Tense dark minor string swells
    stringNotes.push(...padChord(b, 4, pad, bar >= 8 ? 0.68 : 0.56));

    // Nervous creeping heartbeat pizzicato pulse
    pizzNotes.push(
      { beat: b + 0.0, dur: 0.35, note: pad[0], vel: 0.64 },
      { beat: b + 0.5, dur: 0.3, note: pad[0], vel: 0.44 },
      { beat: b + 2.0, dur: 0.35, note: pad[1], vel: 0.58 },
      { beat: b + 3.5, dur: 0.3, note: pad[2], vel: 0.52 },
    );

    // Rumbling doom ostinato bass
    bassNotes.push(
      { beat: b + 0.0, dur: 1.4, note: root, vel: 0.9 },
      { beat: b + 1.5, dur: 0.45, note: root, vel: 0.72 },
      { beat: b + 2.0, dur: 1.3, note: root, vel: 0.84 },
      { beat: b + 3.5, dur: 0.45, note: drone[1], vel: 0.7 },
    );

    // Relentless ominous Deep Wilderness war-drums!
    hits.push(
      { beat: b + 0.0, kind: 'war_drum', note: drumPitch, vel: 0.94 },
      { beat: b + 0.0, kind: 'timpani', note: drumPitch, vel: 0.78 },
      { beat: b + 1.5, kind: 'war_drum', note: drumPitch, vel: 0.72 },
      { beat: b + 2.0, kind: 'frame_low', vel: 0.74 },
      { beat: b + 2.5, kind: 'rim', vel: 0.46 },
      { beat: b + 3.0, kind: 'war_drum', note: drumPitch, vel: 0.82 },
    );
    if (bar >= 8) {
      hits.push(
        { beat: b + 1.0, kind: 'snare', vel: 0.48 },
        { beat: b + 3.5, kind: 'snare', vel: 0.56 },
      );
    }
    if (bar === 7 || bar === 15) {
      hits.push(
        { beat: b + 2.5, kind: 'timpani', note: 'G1', vel: 0.72 },
        { beat: b + 3.0, kind: 'war_drum', note: 'G1', vel: 0.84 },
        { beat: b + 3.5, kind: 'timpani', note: 'G1', vel: 0.92 },
        { beat: b + 3.75, kind: 'snare', vel: 0.74 },
      );
    }
  });

  // Stark menacing brass doom horn calls in C Phrygian
  const brassLeadNotes: NoteEvent[] = melody(0, [
    // Section A
    ['C4', 1.5, 0.86], ['Eb4', 0.5, 0.84], ['G4', 2.0, 0.92],
    ['Ab4', 1.5, 0.92], ['G4', 0.5, 0.86], ['Db4', 2.0, 0.88],
    ['C4', 1.0, 0.84], ['G4', 1.5, 0.92], ['Eb4', 1.5, 0.86],
    ['D4', 1.5, 0.88], ['B3', 0.5, 0.84], ['G3', 2.0, 0.84],
    ['F4', 1.5, 0.9], ['Ab4', 0.5, 0.92], ['G4', 1.0, 0.88], ['F4', 1.0, 0.86],
    ['Eb4', 2.0, 0.88], ['C4', 1.5, 0.84], [null, 0.5],
    ['Db4', 1.5, 0.9], ['F4', 0.5, 0.9], ['Ab4', 1.5, 0.94], ['G4', 0.5, 0.88],
    ['G4', 2.0, 0.92], ['B3', 1.5, 0.86], [null, 0.5],

    // Section B — Lava Maze / Crandor Dread Peak
    ['Ab4', 1.5, 0.94], ['G4', 0.5, 0.88], ['Eb4', 1.0, 0.86], ['C4', 1.0, 0.84],
    ['Db4', 1.5, 0.92], ['F4', 0.5, 0.92], ['Ab4', 2.0, 0.96],
    ['G4', 1.5, 0.94], ['Eb4', 0.5, 0.88], ['C4', 2.0, 0.88],
    ['D4', 1.5, 0.9], ['F4', 0.5, 0.9], ['B3', 2.0, 0.88],
    ['Gb4', 1.5, 0.96], ['Eb4', 0.5, 0.88], ['C4', 2.0, 0.88],
    ['F4', 1.5, 0.92], ['Eb4', 0.5, 0.88], ['C4', 1.0, 0.86], ['Ab3', 1.0, 0.84],
    ['Db4', 1.5, 0.92], ['F4', 0.5, 0.92], ['G4', 1.0, 0.94], ['B3', 1.0, 0.9],
    ['C4', 3.0, 0.94], [null, 1.0],
  ]);

  // Desolate scorched-earth hollow oboe cries answering in Section B
  const oboeNotes: NoteEvent[] = melody(32, [
    [null, 2.0], ['C5', 1.0, 0.72], ['Ab4', 1.0, 0.68],
    [null, 2.0], ['Db5', 1.0, 0.74], ['Bb4', 1.0, 0.68],
    ['G4', 1.5, 0.72], ['C5', 0.5, 0.74], ['Eb5', 1.5, 0.78], [null, 0.5],
    ['D5', 1.5, 0.76], ['B4', 0.5, 0.72], ['G4', 2.0, 0.7],
    ['Gb5', 1.5, 0.78], ['Eb5', 0.5, 0.74], ['C5', 2.0, 0.74],
    ['Ab4', 1.5, 0.74], ['G4', 0.5, 0.7], ['F4', 2.0, 0.7],
    ['Ab4', 1.0, 0.74], ['F4', 1.0, 0.72], ['D4', 1.0, 0.72], ['B4', 1.0, 0.76],
    ['C5', 2.5, 0.78], [null, 1.5],
  ]);

  return {
    id: 'wilderness_dread',
    name: 'Deep Wilderness',
    zone: 'wilderness',
    unlockHint: 'Unlocked in The Wilderness, Lava Maze, Chaos Temple & Crandor',
    bpm,
    beatsPerBar,
    totalBeats,
    durationSec: durationFromBeats(totalBeats, bpm),
    description: 'Ominous C-Phrygian war drums, brooding brass drone, and tense minor strings for Deep Wilderness & Crandor.',
    channels: [
      { voice: 'brass', pan: 0.08, gain: 0.92, notes: brassLeadNotes },
      { voice: 'brass', pan: -0.18, gain: 0.66, notes: brassDroneNotes },
      { voice: 'strings', pan: 0, gain: 0.86, notes: stringNotes },
      { voice: 'woodwind', pan: 0.22, gain: 0.74, notes: oboeNotes },
      { voice: 'pizzicato', pan: -0.24, gain: 0.68, notes: pizzNotes },
      { voice: 'bass', pan: -0.04, gain: 0.92, notes: bassNotes },
    ],
    percussion: { pan: 0, gain: 0.96, hits },
  };
}

// ===========================================================================
// Track Registry & Comprehensive 8-Kingdom Zone Resolution
// ===========================================================================

export const F2P_MUSIC_TRACK_IDS: readonly MusicTrackId[] = [
  'scape_main',
  'newbie_melody',
  'harmony',
  'autumn_voyage',
  'yesteryear',
  'flute_salad',
  'book_of_spells',
  'vision',
  'unknown_land',
  'spooky',
  'swamp_song',
  'sea_shanty',
  'jungle_island',
  'garden',
  'adventure',
  'medieval',
  'grand_exchange',
  'forever',
  'barbarianism',
  'stronghold',
  'fanfare',
  'long_way_home',
  'dwarf_theme',
  'goblin_village',
  'al_kharid',
  'arabian',
  'duel_arena',
  'scape_cave',
  'rune_essence',
  'camdozaal',
  'camelot',
  'morytania',
  'zanaris',
  'kbd_lair',
  'tzhaar_fight_cave',
  'god_wars',
  'wilderness_dread',
  'battle_fanfare',
] as const;

export const MUSIC_TRACK_IDS: readonly MusicTrackId[] = F2P_MUSIC_TRACK_IDS;

export const MUSIC_TRACKS: Readonly<Record<MusicTrackId, MusicTrackData>> = {
  scape_main: { ...buildScapeMain(), scope: 'f2p' },
  newbie_melody: { ...buildNewbieMelody(), scope: 'f2p' },
  harmony: { ...buildHarmony(), scope: 'f2p' },
  autumn_voyage: { ...buildAutumnVoyage(), scope: 'f2p' },
  yesteryear: { ...buildYesteryear(), scope: 'f2p' },
  flute_salad: { ...buildFluteSalad(), scope: 'f2p' },
  book_of_spells: buildBookOfSpells(),
  vision: buildVision(),
  unknown_land: buildUnknownLand(),
  spooky: { ...buildSpooky(), scope: 'f2p' },
  swamp_song: { ...buildSwampSong(), scope: 'f2p' },
  sea_shanty: { ...buildSeaShanty(), scope: 'f2p' },
  jungle_island: buildJungleIsland(),
  garden: buildGarden(),
  adventure: buildAdventure(),
  medieval: { ...buildMedieval(), scope: 'f2p' },
  grand_exchange: { ...buildGrandExchange(), scope: 'f2p' },
  forever: buildForever(),
  barbarianism: { ...buildBarbarianism(), scope: 'f2p' },
  stronghold: buildStronghold(),
  fanfare: { ...buildFanfare(), scope: 'f2p' },
  long_way_home: buildLongWayHome(),
  dwarf_theme: buildDwarfTheme(),
  goblin_village: buildGoblinVillage(),
  al_kharid: { ...buildAlKharid(), scope: 'f2p' },
  arabian: buildArabian(),
  duel_arena: buildDuelArena(),
  scape_cave: buildScapeCave(),
  rune_essence: buildRuneEssence(),
  camdozaal: buildCamdozaal(),
  camelot: {
    ...buildCamelot(),
    scope: 'f2p',
    zone: "Warriors' Guild / Burthorpe / Taverley",
    unlockHint: "Unlocked in Burthorpe, Warriors' Guild & Taverley",
  },
  morytania: {
    ...buildMorytania(),
    scope: 'f2p',
    zone: 'Barrows Crypt / Slayer Tower',
    unlockHint: 'Unlocked at Paterdomus Temple, Barrows Crypt & Slayer Tower',
  },
  zanaris: buildZanaris(),
  kbd_lair: buildKbdLair(),
  tzhaar_fight_cave: buildTzhaarFightCave(),
  god_wars: buildGodWars(),
  wilderness_dread: { ...buildWildernessDread(), scope: 'f2p' },
  battle_fanfare: { ...buildBattleFanfare(), scope: 'f2p' },
};

function trackToMeta(t: MusicTrackData): MusicTrackMeta {
  return {
    id: t.id,
    name: t.name,
    zone: t.zone,
    unlockHint: t.unlockHint,
    scope: t.scope ?? 'f2p',
    bpm: t.bpm,
    durationSec: t.durationSec,
    description: t.description,
  };
}

/** Complete list of all 34 tracks (32 F2P + 2 legacy bonus). */
export const ALL_MUSIC_TRACK_LIST: readonly MusicTrackMeta[] = MUSIC_TRACK_IDS.map((id) =>
  trackToMeta(MUSIC_TRACKS[id]),
);

/** 100% Unlockable F2P Music Player track list (32/32 genuinely unlockable across Gielinor F2P!). */
export const MUSIC_TRACK_LIST: readonly MusicTrackMeta[] = F2P_MUSIC_TRACK_IDS.map((id) =>
  trackToMeta(MUSIC_TRACKS[id]),
);

export function isValidTrackId(value: string): value is MusicTrackId {
  return Object.prototype.hasOwnProperty.call(MUSIC_TRACKS, value);
}

export function isF2pTrackId(value: string): value is MusicTrackId {
  return isValidTrackId(value) && (MUSIC_TRACKS[value].scope ?? 'f2p') === 'f2p';
}

/**
 * Resolve any world zone ID, sub-zone, dungeon, altar, or direct track ID across
 * Open OldRune to its canonical MusicTrackId.
 */
export function resolveTrackForZone(zone: string): MusicTrackId {
  const normalized = zone.trim().toLowerCase().replace(/[\s'-]+/g, '_');

  // Direct MusicTrackId match
  if (isValidTrackId(normalized)) {
    return normalized;
  }

  // Login / Title screen
  if (
    normalized === 'login' ||
    normalized === 'title' ||
    normalized === 'menu' ||
    normalized === 'title_screen' ||
    normalized === 'title_fanfare' ||
    normalized.includes('login')
  ) {
    return 'scape_main';
  }

  // Tutorial Cavern (authentic Scape Cave underground on Tutorial Island!)
  if (normalized === 'cavern_tutorial' || normalized.includes('tutorial_cavern')) {
    return 'scape_cave';
  }

  // Tutorial Island Surface (all surface instructors)
  if (
    normalized.includes('tutorial') ||
    normalized.includes('newbie') ||
    normalized.includes('survival_expert') ||
    normalized.includes('master_chef') ||
    normalized.includes('quest_guide') ||
    normalized.includes('mining_instructor') ||
    normalized.includes('combat_instructor') ||
    normalized.includes('financial_advisor') ||
    normalized.includes('brother_brace') ||
    normalized.includes('magic_instructor')
  ) {
    return 'newbie_melody';
  }

  // TzHaar Fight Cave (TzTok-Jad Boss Arena — check before Karamja/Volcano!)
  if (
    normalized.includes('tzhaar') ||
    normalized.includes('fight_cave') ||
    normalized.includes('tztok') ||
    normalized === 'jad'
  ) {
    return 'tzhaar_fight_cave';
  }

  // God Wars Dungeon (General Graardor / Bandos Stronghold — check before Ice Mountain/Dungeon!)
  if (
    normalized.includes('god_wars') ||
    normalized.includes('godwars') ||
    normalized.includes('graardor') ||
    normalized.includes('bandos')
  ) {
    return 'god_wars';
  }

  // Zanaris Moonlit Fairy Market Glade (check before Swamp!)
  if (normalized.includes('zanaris') || normalized.includes('fairy')) {
    return 'zanaris';
  }

  // King Black Dragon Lair & Taverley Dragon Dungeon (check before Taverley/Wilderness/Cave!)
  if (
    normalized.includes('kbd') ||
    normalized.includes('king_black_dragon') ||
    normalized.includes('taverley_dungeon')
  ) {
    return 'kbd_lair';
  }

  // Barrows Crypt & Paterdomus (Morytania — check before generic dungeon/spooky!)
  if (
    normalized.includes('barrows') ||
    normalized.includes('morytania') ||
    normalized.includes('paterdomus') ||
    normalized.includes('canifis') ||
    normalized.includes('phasmatys') ||
    normalized.includes('ectofuntus') ||
    normalized.includes('darkmeyer') ||
    normalized.includes('meiyerditch') ||
    normalized.includes('slayer_tower') ||
    normalized.includes('mort_myre')
  ) {
    return 'morytania';
  }

  // Duel Arena (check before Al Kharid & generic combat!)
  if (normalized.includes('duel_arena')) {
    return 'duel_arena';
  }

  // Stronghold of Security (All 4 Floors!)
  if (normalized.includes('stronghold_of_security') || normalized === 'stronghold') {
    return 'stronghold';
  }

  // Runecrafting Altars & Rune Essence Mine (check before Spooky / Swamp / Fire!)
  if (
    normalized.includes('rune_essence') ||
    normalized.includes('air_altar') ||
    normalized.includes('mind_altar') ||
    normalized.includes('water_altar') ||
    normalized.includes('earth_altar') ||
    normalized.includes('fire_altar') ||
    normalized.includes('body_altar')
  ) {
    return 'rune_essence';
  }

  // Dwarven Mine, Mining Guild & Ice Mountain (check before generic dungeon/snow!)
  if (
    normalized.includes('dwarven_mine') ||
    normalized.includes('mining_guild') ||
    normalized.includes('ice_mountain') ||
    normalized.includes('dwarf')
  ) {
    return 'dwarf_theme';
  }

  // Ruins of Camdozaal, Asgarnian Ice Dungeon, Daemonheim & Corsair Cove
  if (
    normalized.includes('camdozaal') ||
    normalized.includes('asgarnian_ice') ||
    normalized.includes('daemonheim') ||
    normalized.includes('corsair')
  ) {
    return 'camdozaal';
  }

  // Subterranean Caves, Sewers, Giant Mole Lair, Edgeville/Varrock Dungeon, Lumbridge Cellar & Melzar's Maze
  if (
    normalized === 'caverns_and_altar' ||
    normalized.includes('giant_mole') ||
    normalized.includes('mole_lair') ||
    normalized.includes('varrock_dungeon') ||
    normalized.includes('edgeville_dungeon') ||
    normalized.includes('varrock_sewer') ||
    normalized.includes('draynor_sewer') ||
    normalized.includes('lumbridge_cellar') ||
    normalized.includes('melzar') ||
    normalized.includes('wizards_basement') ||
    normalized.includes('sewer') ||
    normalized.includes('cavern')
  ) {
    return 'scape_cave';
  }

  // Active Boss / Combat Encounters & Black Knights' Fortress
  if (
    normalized === 'combat' ||
    normalized === 'battle' ||
    normalized === 'boss' ||
    normalized === 'pvp' ||
    normalized.includes('combat') ||
    normalized.includes('battle') ||
    normalized.includes('boss') ||
    normalized.includes('black_knight') ||
    normalized.includes('goblin_raid') ||
    normalized.includes('lesser_demon') ||
    normalized.includes('elvarg') ||
    normalized.includes('obor') ||
    normalized.includes('bryophyta') ||
    normalized.includes('delrith')
  ) {
    return 'battle_fanfare';
  }

  // Deep Wilderness, Frozen Waste Plateau, Crandor Island & Karamja Volcano Dungeon
  if (
    normalized === 'wilderness' ||
    normalized === 'wildy' ||
    normalized.includes('wilderness') ||
    normalized.includes('frozen_waste') ||
    normalized.includes('lava_maze') ||
    normalized.includes('lava_dragon') ||
    normalized.includes('red_dragon') ||
    normalized.includes('chaos_temple') ||
    normalized.includes('bone_yard') ||
    normalized.includes('boneyard') ||
    normalized.includes('graveyard_of_shadows') ||
    normalized.includes('forgotten_cemetery') ||
    normalized.includes('demonic_ruins') ||
    normalized.includes('deserted_keep') ||
    normalized.includes('pirates_hideout') ||
    normalized.includes('scorpion_pit') ||
    normalized.includes('bandit_camp') ||
    normalized.includes('dark_warrior') ||
    normalized.includes('rogues_castle') ||
    normalized.includes('mage_arena') ||
    normalized.includes('ice_plateau') ||
    normalized.includes('crandor') ||
    normalized.includes('karamja_dungeon') ||
    normalized.includes('volcano')
  ) {
    return 'wilderness_dread';
  }

  // Wizards' Tower (distinct from Draynor Manor!)
  if (normalized.includes('wizards_tower') || normalized.includes('wizard_tower')) {
    return 'vision';
  }

  // Karamja Island, Musa Point & Banana Plantation (distinct from Port Sarim!)
  if (
    normalized.includes('karamja') ||
    normalized.includes('musa_point') ||
    normalized.includes('brimhaven') ||
    normalized.includes('tai_bwo') ||
    normalized.includes('shilo') ||
    normalized.includes('kharazi') ||
    normalized.includes('jungle') ||
    normalized.includes('ape_atoll')
  ) {
    return 'jungle_island';
  }

  // Camelot Knights: Warriors' Guild, Burthorpe, Death Plateau, Taverley & Kandarin
  if (
    normalized.includes('camelot') ||
    normalized.includes('warriors_guild') ||
    normalized.includes('heroes_guild') ||
    normalized.includes('burthorpe') ||
    normalized.includes('death_plateau') ||
    normalized.includes('taverley') ||
    normalized.includes('kandarin') ||
    normalized.includes('catherby') ||
    normalized.includes('seers') ||
    normalized.includes('ardougne') ||
    normalized.includes('yanille') ||
    normalized.includes('magic_guild') ||
    normalized.includes('castle_wars') ||
    normalized.includes('prifddinas') ||
    normalized.includes('tirannwn') ||
    normalized.includes('isafdar') ||
    normalized.includes('gnome_stronghold') ||
    normalized.includes('tree_gnome') ||
    normalized.includes('feldip')
  ) {
    return 'camelot';
  }

  // Goblin Village
  if (normalized.includes('goblin_village') || normalized.includes('goblin_camp')) {
    return 'goblin_village';
  }

  // Rimmington, Crafting Guild & Falador South Farms
  if (
    normalized.includes('rimmington') ||
    normalized.includes('crafting_guild') ||
    normalized.includes('falador_farm') ||
    normalized.includes('cabbage_patch')
  ) {
    return 'long_way_home';
  }

  // Edgeville & Edgeville Monastery
  if (normalized.includes('edgeville')) {
    return 'forever';
  }

  // Asgarnia: Falador, White Knights' Castle, Party Room, Artisans' Workshop & Clan Camp
  if (
    normalized.includes('falador') ||
    normalized.includes('asgarnia') ||
    normalized.includes('artisans_workshop') ||
    normalized.includes('clan_camp') ||
    normalized.includes('party_room') ||
    normalized.includes('white_knight') ||
    normalized.includes('white_wolf')
  ) {
    return 'fanfare';
  }

  // Grand Exchange (check before Varrock!)
  if (
    normalized === 'ge' ||
    normalized === 'grand_exchange' ||
    normalized.includes('grand_exchange') ||
    normalized.includes('exchange')
  ) {
    return 'grand_exchange';
  }

  // Barbarian Village & Gunnarsgrunn
  if (
    normalized.includes('barbarian') ||
    normalized.includes('gunnar') ||
    normalized.includes('longhall') ||
    normalized.includes('fremennik') ||
    normalized.includes('rellekka') ||
    normalized.includes('trollheim')
  ) {
    return 'barbarianism';
  }

  // Varrock Palace, Museum & Champions' Guild -> Adventure!
  if (
    normalized.includes('varrock_palace') ||
    normalized.includes('palace_square') ||
    normalized.includes('champions_guild') ||
    normalized.includes('varrock_museum')
  ) {
    return 'adventure';
  }

  // Varrock Central Square & Banks -> Garden!
  if (
    normalized === 'varrock' ||
    normalized.includes('varrock_square') ||
    normalized.includes('varrock_west') ||
    normalized.includes('varrock_center') ||
    normalized.includes('blue_moon')
  ) {
    return 'garden';
  }

  // Varrock East, Gates, Lumber Yard, Cooks' Guild & Jolly Boar -> Medieval!
  if (
    normalized.startsWith('varrock_') ||
    normalized.includes('varrock') ||
    normalized.includes('kings_road') ||
    normalized.includes('cooks_guild') ||
    normalized.includes('jolly_boar') ||
    normalized.includes('lumber_yard') ||
    normalized.includes('silvarea')
  ) {
    return 'medieval';
  }

  // Digsite & Exam Centre -> Autumn Voyage
  if (normalized.includes('digsite') || normalized.includes('exam_centre')) {
    return 'autumn_voyage';
  }

  // Al Kharid Mining Chasm, Shantay Pass, Citharede Abbey & Northern Desert -> Arabian!
  if (
    normalized.includes('al_kharid_mine') ||
    normalized.includes('scorpion') ||
    normalized.includes('shantay') ||
    normalized.includes('citharede') ||
    normalized.includes('mage_training') ||
    normalized.includes('arabian')
  ) {
    return 'arabian';
  }

  // Al Kharid Palace, Bazaar & Kharidian Desert
  if (
    normalized === 'al_kharid' ||
    normalized.startsWith('al_kharid_') ||
    normalized.includes('al_kharid') ||
    normalized.includes('kharid') ||
    normalized.includes('desert') ||
    normalized.includes('oasis') ||
    normalized.includes('bazaar') ||
    normalized.includes('toll_gate') ||
    normalized.includes('pollnivneach') ||
    normalized.includes('agility_pyramid') ||
    normalized.includes('nardah') ||
    normalized.includes('sophanem') ||
    normalized.includes('menaphos') ||
    normalized.includes('river_elid')
  ) {
    return 'al_kharid';
  }

  // Book of Spells (Lumbridge West / Swamp West / Magic path)
  if (
    normalized.includes('lumbridge_west') ||
    normalized.includes('swamp_west') ||
    normalized.includes('magic_path') ||
    normalized.includes('book_of_spells')
  ) {
    return 'book_of_spells';
  }

  // Lumbridge Swamp & Bog
  if (
    normalized.includes('swamp') ||
    normalized.includes('marsh') ||
    normalized.includes('bog') ||
    normalized.includes('urhney') ||
    normalized.includes('zanaris')
  ) {
    return 'swamp_song';
  }

  // Draynor Village Market, Bank & Willow Pond (check before Draynor Manor!)
  if (normalized === 'draynor_village' || normalized.includes('draynor_market')) {
    return 'unknown_land';
  }

  // Draynor Woods, Lumbridge Woods & Taverley Forest
  if (
    normalized.includes('woods') ||
    normalized.includes('forest') ||
    normalized.includes('grove') ||
    normalized.includes('willow') ||
    normalized.includes('taverley') ||
    normalized.includes('goblin_hut')
  ) {
    return 'flute_salad';
  }

  // Draynor Manor, Crypt, Graveyard & Haunted Estates
  if (
    normalized === 'draynor' ||
    normalized.startsWith('draynor_') ||
    normalized.includes('draynor') ||
    normalized.includes('manor') ||
    normalized.includes('graveyard') ||
    normalized.includes('crypt') ||
    normalized.includes('haunted') ||
    normalized.includes('wizard')
  ) {
    return 'spooky';
  }

  // River Lum, Bridges, Piers, Port Sarim & Mudskipper Point
  if (
    normalized.includes('river') ||
    normalized.includes('dock') ||
    normalized.includes('pier') ||
    normalized.includes('port') ||
    normalized.includes('sarim') ||
    normalized.includes('shanty') ||
    /(^|_)bridge($|_)/.test(normalized) ||
    normalized.includes('fishing') ||
    normalized.includes('waterfall') ||
    normalized.includes('mudskipper') ||
    normalized.includes('entrana')
  ) {
    return 'sea_shanty';
  }

  // Lumbridge South, Mill Lane Mill, Fred's Farm & Sheep Pasture
  if (
    normalized.includes('mill') ||
    normalized.includes('windmill') ||
    normalized.includes('lumbridge_south') ||
    normalized.includes('meadow') ||
    normalized.includes('fred') ||
    normalized.includes('sheep') ||
    normalized.includes('wheat')
  ) {
    return 'yesteryear';
  }

  // Lumbridge Roads, Farms, Cow Field, Chicken Coop & Market Road
  if (
    normalized.includes('road') ||
    normalized.includes('farm') ||
    normalized.includes('cow') ||
    normalized.includes('chicken') ||
    normalized.includes('pasture') ||
    normalized.includes('lumbridge_north') ||
    normalized.includes('lumbridge_east') ||
    normalized.includes('crossroad') ||
    normalized.includes('market')
  ) {
    return 'autumn_voyage';
  }

  // Lumbridge Castle, Courtyard, Chapel, Church & Default Gielinor hub
  return 'harmony';
}

/**
 * Regional playlist pools for authentic OSRS Modern Area Shuffle mode:
 * smoothly rotates regional tracks when the current piece finishes!
 */
export function getTracksForZone(zone: string): readonly MusicTrackId[] {
  const primary = resolveTrackForZone(zone);
  const n = zone.trim().toLowerCase().replace(/[\s'-]+/g, '_');

  if (n.includes('lumbridge') && !n.includes('swamp') && !n.includes('cellar')) {
    return [primary, 'harmony', 'autumn_voyage', 'yesteryear', 'flute_salad', 'book_of_spells'].filter(
      (id, idx, arr) => arr.indexOf(id) === idx,
    ) as MusicTrackId[];
  }
  if (n.includes('varrock') || n.includes('grand_exchange') || n === 'ge') {
    return [primary, 'garden', 'adventure', 'medieval', 'grand_exchange'].filter(
      (id, idx, arr) => arr.indexOf(id) === idx,
    ) as MusicTrackId[];
  }
  if (n.includes('falador') || n.includes('rimmington') || n.includes('asgarnia')) {
    return [primary, 'fanfare', 'long_way_home', 'dwarf_theme'].filter(
      (id, idx, arr) => arr.indexOf(id) === idx,
    ) as MusicTrackId[];
  }
  if (n.includes('al_kharid') || n.includes('desert') || n.includes('duel_arena')) {
    return [primary, 'al_kharid', 'arabian', 'duel_arena'].filter(
      (id, idx, arr) => arr.indexOf(id) === idx,
    ) as MusicTrackId[];
  }
  if (n.includes('draynor') || n.includes('wizard')) {
    return [primary, 'unknown_land', 'flute_salad', 'vision', 'spooky'].filter(
      (id, idx, arr) => arr.indexOf(id) === idx,
    ) as MusicTrackId[];
  }
  if (n.includes('wilderness') || n.includes('crandor') || n.includes('frozen_waste') || n.includes('kbd')) {
    return [primary, 'wilderness_dread', 'kbd_lair', 'battle_fanfare'].filter(
      (id, idx, arr) => arr.indexOf(id) === idx,
    ) as MusicTrackId[];
  }
  if (n.includes('tzhaar') || n.includes('fight_cave') || n.includes('jad')) {
    return [primary, 'tzhaar_fight_cave', 'kbd_lair', 'battle_fanfare'].filter(
      (id, idx, arr) => arr.indexOf(id) === idx,
    ) as MusicTrackId[];
  }
  if (n.includes('god_wars') || n.includes('godwars') || n.includes('bandos') || n.includes('graardor')) {
    return [primary, 'god_wars', 'barbarianism', 'battle_fanfare'].filter(
      (id, idx, arr) => arr.indexOf(id) === idx,
    ) as MusicTrackId[];
  }
  if (n.includes('barrows') || n.includes('paterdomus') || n.includes('morytania')) {
    return [primary, 'morytania', 'spooky', 'scape_cave'].filter(
      (id, idx, arr) => arr.indexOf(id) === idx,
    ) as MusicTrackId[];
  }
  if (n.includes('zanaris') || n.includes('fairy')) {
    return [primary, 'zanaris', 'vision', 'rune_essence'].filter(
      (id, idx, arr) => arr.indexOf(id) === idx,
    ) as MusicTrackId[];
  }
  if (n.includes('burthorpe') || n.includes('taverley') || n.includes('warriors_guild')) {
    return [primary, 'camelot', 'fanfare', 'flute_salad'].filter(
      (id, idx, arr) => arr.indexOf(id) === idx,
    ) as MusicTrackId[];
  }
  if (n.includes('karamja') || n.includes('port_sarim') || n.includes('mudskipper')) {
    return [primary, 'jungle_island', 'sea_shanty', 'camdozaal'].filter(
      (id, idx, arr) => arr.indexOf(id) === idx,
    ) as MusicTrackId[];
  }
  if (n.includes('dungeon') || n.includes('sewer') || n.includes('cavern') || n.includes('stronghold')) {
    return [primary, 'scape_cave', 'stronghold', 'dwarf_theme', 'camdozaal'].filter(
      (id, idx, arr) => arr.indexOf(id) === idx,
    ) as MusicTrackId[];
  }

  return [primary];
}
