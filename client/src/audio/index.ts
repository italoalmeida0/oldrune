/**
 * Clean public entrypoint for Open OldRune's Retro 2007 Fantasy Baroque MIDI & SFX WebAudio Engine.
 * Zero external dependencies — pure WebAudio API.
 */

export {
  AudioEngine,
  audioEngine,
  computeSpatialPan,
  type AudioBus,
  type AudioEngineState,
  type AudioStateListener,
  type MusicAreaMode,
  type PlaySfxOptions,
  type PlayTrackOptions,
  type SetZoneOptions,
  type SpatialAudioResult,
  type TrackUnlockListener,
} from './AudioEngine';

export {
  ALL_MUSIC_TRACK_LIST,
  F2P_MUSIC_TRACK_IDS,
  MUSIC_TRACKS,
  MUSIC_TRACK_IDS,
  MUSIC_TRACK_LIST,
  getTracksForZone,
  isF2pTrackId,
  isValidTrackId,
  resolveTrackForZone,
  type MelodicTrackChannel,
  type MusicTrackData,
  type MusicTrackId,
  type MusicTrackMeta,
  type MusicTrackScope,
  type NoteEvent,
  type PercussionEvent,
  type PercussionTrackChannel,
} from './musicTracks';

export {
  JINGLE_DUCK_DURATIONS_SEC,
  SFX_ALIASES,
  SFX_CATEGORIES,
  SFX_COOLDOWNS_MS,
  SFX_NAMES,
  getOrganicPitchScale,
  isValidSfxName,
  resolveSfxName,
  synthesizeSfx,
  type SfxCategory,
  type SfxName,
  type SfxSynthParams,
} from './sfx';

export {
  AmbienceController,
  resolveAmbienceForZone,
  type AmbiencePreset,
} from './ambience';

export {
  noteToFreq,
  playBagpipeNote,
  playCelestaNote,
  playMarimbaNote,
  playMelodicVoice,
  playPercussionHit,
  type InstrumentVoice,
  type MelodicVoice,
  type PercussionKind,
  type PercussionPlayParams,
  type VoicePlayParams,
} from './synthUtils';
