/**
 * Core Procedural WebAudio Engine for Open OldRune (retro 2007 fantasy).
 * Features:
 * - Browser autoplay-safe unlocking with pre-unlock queuing
 * - Sample-accurate lookahead MIDI-SoundFont sequencer with seamless looping & crossfades
 * - Fine-grained 0–100% Master + 3 independent OSRS volume buses (Music, SFX, Ambience) + per-bus & global Mute
 * - Click-free setTargetAtTime gain smoothing for live 0–100% slider dragging
 * - Auto-zone music & ambience switching + Manual Music Player selection
 * - OSRS Track Unlock registry persisted to localStorage + unlock notifications
 * - 250-player burst & polyphony protection (per-SFX cooldowns, category caps, priority bypass, master limiter)
 * - Reactive HUD state subscription API
 */

import {
  AmbienceController,
  resolveAmbienceForZone,
  type AmbiencePreset,
} from './ambience';
import {
  ALL_MUSIC_TRACK_LIST,
  F2P_MUSIC_TRACK_IDS,
  MUSIC_TRACKS,
  MUSIC_TRACK_IDS,
  MUSIC_TRACK_LIST,
  getTracksForZone,
  isF2pTrackId,
  isValidTrackId,
  resolveTrackForZone,
  type MusicTrackData,
  type MusicTrackId,
  type MusicTrackMeta,
  type NoteEvent,
  type PercussionEvent,
} from './musicTracks';
import {
  JINGLE_DUCK_DURATIONS_SEC,
  SFX_CATEGORIES,
  SFX_COOLDOWNS_MS,
  getOrganicPitchScale,
  resolveSfxName,
  synthesizeSfx,
  type SfxCategory,
  type SfxName,
} from './sfx';
import {
  clamp,
  createHallReverbImpulse,
  noteToFreq,
  playMelodicVoice,
  playPercussionHit,
  type MelodicVoice,
} from './synthUtils';

export interface PlayTrackOptions {
  /** Crossfade duration in seconds (default: 1.25s, or 0.45s from silence). */
  crossfadeSec?: number;
  /** Restart the track from beat 0 even if it is already playing. */
  forceRestart?: boolean;
  /** Mark selection as manual (locks out automatic setZone switches until setAutoMode(true)). */
  manual?: boolean;
  /** If true, refuse to play locked tracks (default: false — unlocks on play). */
  requireUnlocked?: boolean;
}

export interface SetZoneOptions {
  /** Crossfade duration in seconds (default: 1.4s). */
  crossfadeSec?: number;
  /** Override manual mode and switch immediately. */
  forceAuto?: boolean;
}

export interface PlaySfxOptions {
  /** Per-event volume multiplier (0..1, e.g. for distance attenuation). Default: 1. */
  volume?: number;
  /** Stereo pan (-1 left .. +1 right). Default: 0. */
  pan?: number;
  /** Explicit pitch multiplier (overrides organic pitch variation). */
  pitchScale?: number;
  /** Bypass per-sound throttle cooldown. */
  bypassThrottle?: boolean;
}

export type MusicAreaMode = 'classic' | 'modern';
export type AudioBus = 'master' | 'music' | 'sfx' | 'ambience';

export interface SpatialAudioResult {
  /** Distance-attenuated gain in [0.12, 1.0] (or 0 if out of range). */
  volume: number;
  /** Camera-relative stereo pan in [-0.85, +0.85]. */
  pan: number;
  /** True when the sound source is within maxRange tiles of the listener. */
  inRange: boolean;
}

/**
 * Convert world tile delta + 3D camera yaw (Three.js SceneManager convention:
 * camera at focus + (sin(yaw), cos(yaw)) * dist looking at focus) into smooth
 * distance attenuation & stereo pan [-0.85, +0.85].
 */
export function computeSpatialPan(
  srcX: number,
  srcZ: number,
  listenerX: number,
  listenerZ: number,
  cameraYawRad: number,
  maxRange = 18,
): SpatialAudioResult {
  const dx = srcX - listenerX;
  const dz = srcZ - listenerZ;
  const dist = Math.hypot(dx, dz);
  if (!Number.isFinite(dist) || dist > maxRange) {
    return { volume: 0, pan: 0, inRange: false };
  }
  if (dist < 0.35) {
    return { volume: 1.0, pan: 0, inRange: true };
  }
  const volume = clamp(1 - dist / maxRange, 0.12, 1.0);
  // Camera right vector R = (cos(yaw), 0, -sin(yaw))
  const rightDot = dx * Math.cos(cameraYawRad) - dz * Math.sin(cameraYawRad);
  const lateral = rightDot / dist;
  const nearCenterBlend = Math.min(1, dist / 2.2);
  const pan = clamp(lateral * nearCenterBlend * 0.85, -0.85, 0.85);
  return { volume, pan, inRange: true };
}

export interface AudioEngineState {
  unlocked: boolean;
  muted: boolean;
  musicMuted: boolean;
  sfxMuted: boolean;
  ambienceMuted: boolean;
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  ambienceVolume: number;
  isPlayingMusic: boolean;
  currentTrackId: MusicTrackId | null;
  currentTrack: MusicTrackMeta | null;
  currentZone: string | null;
  autoMode: boolean;
  loopMode: boolean;
  shuffleMode: boolean;
  areaMode: MusicAreaMode;
  ambienceEnabled: boolean;
  currentAmbience: AmbiencePreset;
  unlockedTracks: readonly MusicTrackId[];
  unlockedCount: number;
  totalTracks: number;
}

export type AudioStateListener = (state: AudioEngineState) => void;
export type TrackUnlockListener = (track: MusicTrackMeta) => void;

interface PersistedPrefs {
  masterVolume?: number;
  musicVolume?: number;
  sfxVolume?: number;
  ambienceVolume?: number;
  muted?: boolean;
  musicMuted?: boolean;
  sfxMuted?: boolean;
  ambienceMuted?: boolean;
  ambienceEnabled?: boolean;
  loopMode?: boolean;
  shuffleMode?: boolean;
  areaMode?: MusicAreaMode;
  unlockedTracks?: string[];
}

interface ScheduledChannelEvent {
  beat: number;
  kind: 'melodic' | 'percussion';
  voice?: MelodicVoice;
  pan: number;
  gain: number;
  noteEvent?: NoteEvent;
  percEvent?: PercussionEvent;
}

interface RecentSfxEntry {
  timeMs: number;
  category: SfxCategory;
}

const STORAGE_KEY = 'gielinor_2007_audio_prefs_v1';

const DEFAULT_UNLOCKED_TRACKS: readonly MusicTrackId[] = [
  'scape_main',
  'newbie_melody',
  'harmony',
];

const PRIORITY_SFX: ReadonlySet<SfxName> = new Set<SfxName>([
  'level_up',
  'level_up_combat',
  'level_up_magic',
  'level_up_prayer',
  'level_up_99',
  'quest_complete',
  'tutorial_step',
  'player_death',
  'teleport',
  'home_teleport',
  'ge_complete',
  'trade_accept',
  'spec_attack',
  'demon_roar',
  'dragon_roar',
  'dragon_firebreath',
  'boss_spawn',
  'clue_casket_open',
  'fireworks_burst',
  'pray_altar',
  'runecraft_altar',
  'birds_nest',
  'spec_dds',
  'spec_whip',
  'spec_gmaul',
  'spec_dbaxe',
  'spec_dlong',
  'spec_dscim',
  'spec_msb',
  'dfs_fire',
  'kbd_breath',
  'barrows_chest',
  'fairy_ring',
  'spec_ags',
  'spec_bgs',
  'spec_sgs',
  'spec_dclaws',
  'spec_dbow',
  'jad_magic_warn',
  'jad_ranged_warn',
  'graardor_slam',
  'slayer_task_complete',
]);

const LEVEL_UP_FAMILY: ReadonlySet<SfxName> = new Set<SfxName>([
  'level_up',
  'level_up_combat',
  'level_up_magic',
  'level_up_prayer',
  'level_up_99',
]);

/** Max non-priority SFX per 120ms sliding window by category (protects 250-player bursts). */
const CATEGORY_BURST_CAP: Readonly<Record<SfxCategory, number>> = {
  ui: 6,
  world: 5,
  combat: 7,
  skilling: 6,
  milestone: 6,
};

const GLOBAL_BURST_WINDOW_MS = 120;
const GLOBAL_BURST_MAX = 14;

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function perceptualGain(sliderValue: number): number {
  const v = clamp(sliderValue, 0, 1);
  if (v <= 0.0005) return 0;
  return Math.pow(v, 1.45);
}

/**
 * Click-free AudioParam smoothing via RC exponential approach (`setTargetAtTime`).
 * Starts seamlessly from the true audio-thread interpolated sample value so continuous
 * 0–100% slider drags and mute toggles produce zero clicks, pops, or zipper noise.
 */
function smoothGainRamp(
  param: AudioParam,
  target: number,
  now: number,
  timeConstant = 0.015,
): void {
  param.cancelScheduledValues(now);
  if (typeof param.setTargetAtTime === 'function') {
    param.setTargetAtTime(target, now, timeConstant);
    return;
  }
  param.setValueAtTime(param.value, now);
  param.linearRampToValueAtTime(target, now + timeConstant * 2);
}

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

function toTrackMeta(t: MusicTrackData): MusicTrackMeta {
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

/**
 * Sample-accurate lookahead sequencer for a single looping MusicTrackData instance.
 * Owns its own dry & wet fader GainNodes so crossfading between two tracks is 100% seamless.
 */
class TrackPlayer {
  readonly track: MusicTrackData;
  private readonly ctx: AudioContext;
  private readonly dryGain: GainNode;
  private readonly wetGain: GainNode;
  private readonly events: ScheduledChannelEvent[];
  private readonly secPerBeat: number;
  private readonly loopDurationSec: number;

  private timerId: ReturnType<typeof setInterval> | null = null;
  private cleanupTimerId: ReturnType<typeof setTimeout> | null = null;
  private loopOriginTime = 0;
  private loopIndex = 0;
  private eventCursor = 0;
  private lastTickTime = 0;
  private stopped = false;
  private readonly onCycleComplete?: () => boolean;

  private static readonly LOOKAHEAD_SEC = 0.16;
  private static readonly TICK_INTERVAL_MS = 25;
  private static readonly WET_LEVEL = 0.28;

  constructor(
    ctx: AudioContext,
    track: MusicTrackData,
    musicMasterBus: AudioNode,
    musicReverbInput: AudioNode,
    onCycleComplete?: () => boolean,
  ) {
    this.ctx = ctx;
    this.track = track;
    this.onCycleComplete = onCycleComplete;
    this.secPerBeat = 60 / track.bpm;
    this.loopDurationSec = track.totalBeats * this.secPerBeat;

    this.dryGain = ctx.createGain();
    this.wetGain = ctx.createGain();
    this.dryGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    this.wetGain.gain.setValueAtTime(0.0001, ctx.currentTime);

    this.dryGain.connect(musicMasterBus);
    this.wetGain.connect(musicReverbInput);

    this.events = TrackPlayer.flattenAndSortEvents(track);
  }

  private static flattenAndSortEvents(track: MusicTrackData): ScheduledChannelEvent[] {
    const combined: ScheduledChannelEvent[] = [];

    for (const ch of track.channels) {
      for (const noteEvent of ch.notes) {
        if (noteEvent.beat >= 0 && noteEvent.beat < track.totalBeats) {
          combined.push({
            beat: noteEvent.beat,
            kind: 'melodic',
            voice: ch.voice,
            pan: ch.pan,
            gain: ch.gain,
            noteEvent,
          });
        }
      }
    }

    if (track.percussion) {
      const pCh = track.percussion;
      for (const percEvent of pCh.hits) {
        if (percEvent.beat >= 0 && percEvent.beat < track.totalBeats) {
          combined.push({
            beat: percEvent.beat,
            kind: 'percussion',
            pan: pCh.pan,
            gain: pCh.gain,
            percEvent,
          });
        }
      }
    }

    combined.sort((a, b) => a.beat - b.beat);
    return combined;
  }

  start(fadeInSec: number): void {
    if (this.stopped) return;
    const now = this.ctx.currentTime;
    const fade = Math.max(0.03, fadeInSec);

    this.dryGain.gain.cancelScheduledValues(now);
    this.wetGain.gain.cancelScheduledValues(now);
    this.dryGain.gain.setValueAtTime(0.0001, now);
    this.wetGain.gain.setValueAtTime(0.0001, now);
    this.dryGain.gain.linearRampToValueAtTime(1.0, now + fade);
    this.wetGain.gain.linearRampToValueAtTime(TrackPlayer.WET_LEVEL, now + fade);

    this.loopOriginTime = now + 0.035;
    this.loopIndex = 0;
    this.eventCursor = 0;
    this.lastTickTime = now;

    this.scheduleSlice();
    this.timerId = setInterval(() => this.scheduleSlice(), TrackPlayer.TICK_INTERVAL_MS);
  }

  fadeOutAndStop(fadeOutSec: number): void {
    if (this.stopped) return;
    this.stopped = true;

    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }

    const now = this.ctx.currentTime;
    const fade = Math.max(0.03, fadeOutSec);

    const curDry = this.dryGain.gain.value;
    const curWet = this.wetGain.gain.value;
    this.dryGain.gain.cancelScheduledValues(now);
    this.wetGain.gain.cancelScheduledValues(now);
    this.dryGain.gain.setValueAtTime(curDry, now);
    this.wetGain.gain.setValueAtTime(curWet, now);
    this.dryGain.gain.linearRampToValueAtTime(0.0001, now + fade);
    this.wetGain.gain.linearRampToValueAtTime(0.0001, now + fade);

    this.cleanupTimerId = setTimeout(() => {
      this.disconnect();
    }, Math.ceil((fade + 0.25) * 1000));
  }

  stopImmediate(): void {
    this.stopped = true;
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.cleanupTimerId !== null) {
      clearTimeout(this.cleanupTimerId);
      this.cleanupTimerId = null;
    }
    this.disconnect();
  }

  private disconnect(): void {
    try {
      this.dryGain.disconnect();
    } catch {
      // Already disconnected
    }
    try {
      this.wetGain.disconnect();
    } catch {
      // Already disconnected
    }
  }

  private scheduleSlice(): void {
    if (this.stopped || this.ctx.state !== 'running' || this.events.length === 0) {
      return;
    }

    const now = this.ctx.currentTime;

    // Guard against browser background-tab timer throttling so returning to the tab
    // never fires a burst of overdue notes at once!
    if (now - this.lastTickTime > 0.45) {
      const elapsed = Math.max(0, now - this.loopOriginTime);
      this.loopIndex = Math.floor(elapsed / this.loopDurationSec);
      const beatInLoop = (elapsed % this.loopDurationSec) / this.secPerBeat;
      this.eventCursor = this.events.findIndex((e) => e.beat >= beatInLoop);
      if (this.eventCursor === -1) {
        this.loopIndex += 1;
        this.eventCursor = 0;
      }
    }
    this.lastTickTime = now;

    const horizon = now + TrackPlayer.LOOKAHEAD_SEC;
    let safetyCap = 0;

    while (safetyCap < 120) {
      safetyCap++;
      const ev = this.events[this.eventCursor];
      const evTime =
        this.loopOriginTime +
        this.loopIndex * this.loopDurationSec +
        ev.beat * this.secPerBeat;

      if (evTime >= horizon) {
        break;
      }

      if (evTime >= now - 0.03) {
        const clampedTime = Math.max(now + 0.002, evTime);
        this.triggerEvent(ev, clampedTime);
      }

      this.eventCursor += 1;
      if (this.eventCursor >= this.events.length) {
        this.eventCursor = 0;
        this.loopIndex += 1;
        if (this.onCycleComplete && this.onCycleComplete()) {
          // Engine chose to advance/shuffle to another track cleanly
          break;
        }
      }
    }
  }

  private triggerEvent(ev: ScheduledChannelEvent, time: number): void {
    if (ev.kind === 'melodic' && ev.voice && ev.noteEvent) {
      const n = ev.noteEvent;
      const vel = clamp((n.vel ?? 0.78) * ev.gain, 0.01, 1);
      playMelodicVoice(ev.voice, {
        ctx: this.ctx,
        destination: this.dryGain,
        reverbSend: this.wetGain,
        time,
        freq: noteToFreq(n.note),
        durationSec: Math.max(0.05, n.dur * this.secPerBeat),
        velocity: vel,
        pan: ev.pan,
      });
    } else if (ev.kind === 'percussion' && ev.percEvent) {
      const p = ev.percEvent;
      const vel = clamp((p.vel ?? 0.7) * ev.gain, 0.01, 1);
      playPercussionHit({
        ctx: this.ctx,
        destination: this.dryGain,
        reverbSend: this.wetGain,
        time,
        kind: p.kind,
        velocity: vel,
        freq: p.note !== undefined ? noteToFreq(p.note) : undefined,
        pan: ev.pan,
      });
    }
  }
}

// ===========================================================================
// AudioEngine Main Class
// ===========================================================================

export class AudioEngine {
  private static instance: AudioEngine | null = null;

  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicMasterGain: GainNode | null = null;
  private musicDuckGain: GainNode | null = null;
  private sfxMasterGain: GainNode | null = null;
  private ambienceMasterGain: GainNode | null = null;
  private musicConvolver: ConvolverNode | null = null;
  private sfxConvolver: ConvolverNode | null = null;
  private readonly masterNodes: AudioNode[] = [];

  private activePlayer: TrackPlayer | null = null;
  private readonly fadingPlayers = new Set<TrackPlayer>();
  private ambience: AmbienceController | null = null;

  private _masterVolume = 0.85;
  private _musicVolume = 0.5;
  private _sfxVolume = 0.72;
  private _ambienceVolume = 0.65;
  private _muted = false;
  private _musicMuted = false;
  private _sfxMuted = false;
  private _ambienceMuted = false;
  private _unlocked = false;
  private _autoMode = true;
  private _loopMode = true;
  private _shuffleMode = false;
  private _areaMode: MusicAreaMode = 'classic';
  private _currentTrackId: MusicTrackId | null = null;
  private _currentZone: string | null = null;
  private _wantMusicPlaying = false;
  private _ambienceEnabled = true;
  private _currentAmbience: AmbiencePreset = 'none';
  private _ambienceOverride: AmbiencePreset | null = null;
  private _fireProximity = 0;
  private _waterProximity = 0;
  private _windmillProximity = 0;
  private _indoorAttenuation = false;
  private lastLevelUpFanfareMs = -Infinity;
  private lastQuestFanfareMs = -Infinity;

  private readonly unlockedTracks = new Set<MusicTrackId>(DEFAULT_UNLOCKED_TRACKS);
  private readonly lastSfxTimeMs = new Map<SfxName, number>();
  private readonly recentSfxEntries: RecentSfxEntry[] = [];
  private readonly listeners = new Set<AudioStateListener>();
  private readonly unlockListeners = new Set<TrackUnlockListener>();
  private autoUnlockAttached = false;

  private readonly handleAutoUnlock = (): void => {
    void this.unlock();
  };

  constructor() {
    this.loadPreferences();
    this.attachAutoUnlockListeners();
  }

  /** Access the shared singleton AudioEngine instance. */
  static getInstance(): AudioEngine {
    if (!AudioEngine.instance) {
      AudioEngine.instance = new AudioEngine();
    }
    return AudioEngine.instance;
  }

  // -------------------------------------------------------------------------
  // Independent Volume Controls (Master / Music / SFX / Ambience) & Mutes
  // -------------------------------------------------------------------------

  get masterVolume(): number {
    return this._masterVolume;
  }

  set masterVolume(value: number) {
    this.setMasterVolume(value);
  }

  get musicVolume(): number {
    return this._musicVolume;
  }

  set musicVolume(value: number) {
    this.setMusicVolume(value);
  }

  get sfxVolume(): number {
    return this._sfxVolume;
  }

  set sfxVolume(value: number) {
    this.setSfxVolume(value);
  }

  get ambienceVolume(): number {
    return this._ambienceVolume;
  }

  set ambienceVolume(value: number) {
    this.setAmbienceVolume(value);
  }

  get muted(): boolean {
    return this._muted;
  }

  set muted(value: boolean) {
    this.setMuted(value);
  }

  get musicMuted(): boolean {
    return this._musicMuted;
  }

  set musicMuted(value: boolean) {
    this.setMusicMuted(value);
  }

  get sfxMuted(): boolean {
    return this._sfxMuted;
  }

  set sfxMuted(value: boolean) {
    this.setSfxMuted(value);
  }

  get ambienceMuted(): boolean {
    return this._ambienceMuted;
  }

  set ambienceMuted(value: boolean) {
    this.setAmbienceMuted(value);
  }

  get ambienceEnabled(): boolean {
    return this._ambienceEnabled;
  }

  set ambienceEnabled(enabled: boolean) {
    this.setAmbienceEnabled(enabled);
  }

  getMasterVolume(): number {
    return this._masterVolume;
  }

  setMasterVolume(value: number): void {
    const next = clamp(value, 0, 1);
    if (Math.abs(next - this._masterVolume) < 0.0005) return;
    this._masterVolume = next;
    this.applyGainParameters();
    this.savePreferences();
    this.emitState();
  }

  getMusicVolume(): number {
    return this._musicVolume;
  }

  setMusicVolume(value: number): void {
    const next = clamp(value, 0, 1);
    if (Math.abs(next - this._musicVolume) < 0.0005) return;
    this._musicVolume = next;
    this.applyGainParameters();
    this.savePreferences();
    this.emitState();
  }

  getSfxVolume(): number {
    return this._sfxVolume;
  }

  setSfxVolume(value: number): void {
    const next = clamp(value, 0, 1);
    if (Math.abs(next - this._sfxVolume) < 0.0005) return;
    this._sfxVolume = next;
    this.applyGainParameters();
    this.savePreferences();
    this.emitState();
  }

  getAmbienceVolume(): number {
    return this._ambienceVolume;
  }

  setAmbienceVolume(value: number): void {
    const next = clamp(value, 0, 1);
    if (Math.abs(next - this._ambienceVolume) < 0.0005) return;
    this._ambienceVolume = next;
    this.ambience?.setVolume(next);
    this.applyGainParameters();
    this.savePreferences();
    this.emitState();
  }

  isMuted(): boolean {
    return this._muted;
  }

  setMuted(muted: boolean): void {
    const next = Boolean(muted);
    if (next === this._muted) return;
    this._muted = next;
    this.applyGainParameters();
    this.savePreferences();
    this.emitState();
  }

  toggleMute(): boolean {
    this.setMuted(!this._muted);
    return this._muted;
  }

  isMusicMuted(): boolean {
    return this._musicMuted;
  }

  setMusicMuted(muted: boolean): void {
    const next = Boolean(muted);
    if (next === this._musicMuted) return;
    this._musicMuted = next;
    this.applyGainParameters();
    this.savePreferences();
    this.emitState();
  }

  toggleMusicMute(): boolean {
    this.setMusicMuted(!this._musicMuted);
    return this._musicMuted;
  }

  isSfxMuted(): boolean {
    return this._sfxMuted;
  }

  setSfxMuted(muted: boolean): void {
    const next = Boolean(muted);
    if (next === this._sfxMuted) return;
    this._sfxMuted = next;
    this.applyGainParameters();
    this.savePreferences();
    this.emitState();
  }

  toggleSfxMute(): boolean {
    this.setSfxMuted(!this._sfxMuted);
    return this._sfxMuted;
  }

  isAmbienceMuted(): boolean {
    return this._ambienceMuted;
  }

  setAmbienceMuted(muted: boolean): void {
    const next = Boolean(muted);
    if (next === this._ambienceMuted) return;
    this._ambienceMuted = next;
    this.applyGainParameters();
    this.savePreferences();
    this.emitState();
  }

  toggleAmbienceMute(): boolean {
    this.setAmbienceMuted(!this._ambienceMuted);
    return this._ambienceMuted;
  }

  getBusVolume(bus: AudioBus): number {
    switch (bus) {
      case 'master':
        return this._masterVolume;
      case 'music':
        return this._musicVolume;
      case 'sfx':
        return this._sfxVolume;
      case 'ambience':
        return this._ambienceVolume;
    }
  }

  setBusVolume(bus: AudioBus, value: number): void {
    switch (bus) {
      case 'master':
        this.setMasterVolume(value);
        break;
      case 'music':
        this.setMusicVolume(value);
        break;
      case 'sfx':
        this.setSfxVolume(value);
        break;
      case 'ambience':
        this.setAmbienceVolume(value);
        break;
    }
  }

  isBusMuted(bus: AudioBus): boolean {
    switch (bus) {
      case 'master':
        return this._muted;
      case 'music':
        return this._musicMuted;
      case 'sfx':
        return this._sfxMuted;
      case 'ambience':
        return this._ambienceMuted;
    }
  }

  setBusMuted(bus: AudioBus, muted: boolean): void {
    switch (bus) {
      case 'master':
        this.setMuted(muted);
        break;
      case 'music':
        this.setMusicMuted(muted);
        break;
      case 'sfx':
        this.setSfxMuted(muted);
        break;
      case 'ambience':
        this.setAmbienceMuted(muted);
        break;
    }
  }

  toggleBusMute(bus: AudioBus): boolean {
    const next = !this.isBusMuted(bus);
    this.setBusMuted(bus, next);
    return next;
  }

  isAutoMode(): boolean {
    return this._autoMode;
  }

  setAutoMode(enabled: boolean): void {
    const next = Boolean(enabled);
    if (next === this._autoMode) return;
    this._autoMode = next;
    if (this._autoMode && this._currentZone !== null) {
      const target = resolveTrackForZone(this._currentZone);
      this.playTrack(target, { crossfadeSec: 1.25 });
    }
    this.emitState();
  }

  isLoopMode(): boolean {
    return this._loopMode;
  }

  setLoopMode(enabled: boolean): void {
    const next = Boolean(enabled);
    if (next === this._loopMode) return;
    this._loopMode = next;
    this.savePreferences();
    this.emitState();
  }

  isShuffleMode(): boolean {
    return this._shuffleMode;
  }

  setShuffleMode(enabled: boolean): void {
    const next = Boolean(enabled);
    if (next === this._shuffleMode) return;
    this._shuffleMode = next;
    this.savePreferences();
    this.emitState();
  }

  getAreaMode(): MusicAreaMode {
    return this._areaMode;
  }

  setAreaMode(mode: MusicAreaMode): void {
    if (mode !== 'classic' && mode !== 'modern') return;
    if (mode === this._areaMode) return;
    this._areaMode = mode;
    this.savePreferences();
    this.emitState();
  }

  /** Smoothly duck background music during milestone jingles (level-up, quest complete, death). */
  duckMusic(durationSec: number, targetGain = 0.08): void {
    if (!this.ctx || !this.musicDuckGain) return;
    const now = this.ctx.currentTime;
    const hold = clamp(durationSec, 0.35, 5.0);
    const duckTo = clamp(targetGain, 0.02, 0.9);
    const g = this.musicDuckGain.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(Math.max(0.02, g.value), now);
    g.linearRampToValueAtTime(duckTo, now + 0.08);
    g.setValueAtTime(duckTo, now + hold);
    g.linearRampToValueAtTime(1.0, now + hold + 0.65);
  }

  isAmbienceEnabled(): boolean {
    return this._ambienceEnabled;
  }

  setAmbienceEnabled(enabled: boolean): void {
    const next = Boolean(enabled);
    if (next === this._ambienceEnabled) return;
    this._ambienceEnabled = next;
    this.ambience?.setEnabled(next);
    this.applyGainParameters();
    this.savePreferences();
    this.emitState();
  }

  /** Explicitly set the procedural zone ambience preset. */
  setAmbience(preset: AmbiencePreset, crossfadeSec = 1.3): void {
    this._currentAmbience = preset;
    if (this._unlocked && this.ambience) {
      this.ambience.setPreset(preset, crossfadeSec);
    }
    this.emitState();
  }

  /** Override zone ambience temporarily (e.g. stepping inside Lumbridge Church or Blue Moon Inn). */
  setAmbienceOverride(preset: AmbiencePreset | null, crossfadeSec = 1.1): void {
    if (preset === this._ambienceOverride) return;
    this._ambienceOverride = preset;
    const effective =
      preset ?? (this._currentZone ? resolveAmbienceForZone(this._currentZone) : 'none');
    if (effective !== this._currentAmbience) {
      this._currentAmbience = effective;
      if (this._unlocked && this.ambience) {
        this.ambience.setPreset(effective, crossfadeSec);
      }
      this.emitState();
    }
  }

  /** Blend additive crackling fire ambience (0..1) near a campfire, furnace, or cooking range. */
  setFireProximity(intensity: number): void {
    this._fireProximity = clamp(intensity, 0, 1);
    if (this._unlocked && this.ambience) {
      this.ambience.setFireProximity(this._fireProximity);
    }
  }

  /** Blend additive sparkling fountain / shoreline water ambience (0..1). */
  setWaterProximity(intensity: number): void {
    this._waterProximity = clamp(intensity, 0, 1);
    if (this._unlocked && this.ambience) {
      this.ambience.setWaterProximity(this._waterProximity);
    }
  }

  /** Blend additive rhythmic Mill Lane Mill sail & gear ambience (0..1). */
  setWindmillProximity(intensity: number): void {
    this._windmillProximity = clamp(intensity, 0, 1);
    if (this._unlocked && this.ambience) {
      this.ambience.setWindmillProximity(this._windmillProximity);
    }
  }

  /** Gently attenuate outdoor wind/weather ambience when stepping inside a roofed building. */
  setIndoorAttenuation(indoor: boolean): void {
    const next = Boolean(indoor);
    if (next === this._indoorAttenuation) return;
    this._indoorAttenuation = next;
    if (this._unlocked && this.ambience) {
      this.ambience.setIndoorAttenuation(next);
    }
  }

  // -------------------------------------------------------------------------
  // Track Unlock System (Authentic OSRS Music Player Tab)
  // -------------------------------------------------------------------------

  /** Return all unlocked F2P MusicTrackIds in canonical track list order (32/32 unlockable F2P!). */
  getUnlockedTracks(): readonly MusicTrackId[] {
    return F2P_MUSIC_TRACK_IDS.filter((id) => this.unlockedTracks.has(id));
  }

  /** Check whether a track is unlocked in the player's Music Player. */
  isTrackUnlocked(id: MusicTrackId): boolean {
    return this.unlockedTracks.has(id);
  }

  /**
   * Unlock a music track by ID. Returns true if newly unlocked (so UI can show
   * the classic "You have unlocked a new music track: ..." chat message).
   */
  unlockTrack(id: MusicTrackId): boolean {
    if (!isValidTrackId(id) || this.unlockedTracks.has(id)) {
      return false;
    }
    this.unlockedTracks.add(id);
    this.savePreferences();

    const meta = toTrackMeta(MUSIC_TRACKS[id]);
    for (const listener of this.unlockListeners) {
      try {
        listener(meta);
      } catch {
        // Isolate listener exceptions
      }
    }
    this.emitState();
    return true;
  }

  /** Unlock every track in the Music Player. */
  unlockAllTracks(): void {
    let changed = false;
    for (const id of MUSIC_TRACK_IDS) {
      if (!this.unlockedTracks.has(id)) {
        this.unlockedTracks.add(id);
        changed = true;
      }
    }
    if (changed) {
      this.savePreferences();
      this.emitState();
    }
  }

  /** Subscribe to newly unlocked track events (returns an unsubscribe function). */
  onTrackUnlock(listener: TrackUnlockListener): () => void {
    this.unlockListeners.add(listener);
    return () => {
      this.unlockListeners.delete(listener);
    };
  }

  // -------------------------------------------------------------------------
  // Browser Autoplay-Safe Unlock
  // -------------------------------------------------------------------------

  /**
   * Initialize and resume the WebAudio context on first user gesture (click/keypress/touch).
   * Safe to call multiple times or from event listeners.
   */
  async unlock(): Promise<boolean> {
    if (!this.ensureAudioGraph()) {
      return false;
    }
    const ctx = this.ctx;
    if (!ctx) return false;

    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }

    const isRunning = ctx.state === 'running';
    if (isRunning && !this._unlocked) {
      this._unlocked = true;
      this.detachAutoUnlockListeners();

      if (this._wantMusicPlaying && this._currentTrackId && !this.activePlayer) {
        this.startTrackNow(this._currentTrackId, 0.55);
      }
      if (this._currentAmbience !== 'none') {
        this.ambience?.setPreset(this._currentAmbience, 0.85);
      }
      if (this._fireProximity > 0.02) {
        this.ambience?.setFireProximity(this._fireProximity);
      }
      if (this._waterProximity > 0.02) {
        this.ambience?.setWaterProximity(this._waterProximity);
      }
      if (this._windmillProximity > 0.02) {
        this.ambience?.setWindmillProximity(this._windmillProximity);
      }
      if (this._indoorAttenuation) {
        this.ambience?.setIndoorAttenuation(true);
      }
      this.emitState();
    }

    return isRunning;
  }

  // -------------------------------------------------------------------------
  // Music Playback, Crossfade & Zone Switching
  // -------------------------------------------------------------------------

  /**
   * Smoothly crossfade to a specific music track by ID.
   * If audio is not yet unlocked by a user gesture, queues the track to start upon unlock.
   */
  playTrack(id: MusicTrackId, options?: PlayTrackOptions): void {
    const track = MUSIC_TRACKS[id];
    if (!track) return;

    if (options?.requireUnlocked && !this.unlockedTracks.has(id)) {
      this.playSfx('ui_error');
      // Re-emit authoritative state so any optimistic HUD highlight immediately snaps back!
      this.emitState();
      return;
    }

    // Playing a track naturally unlocks it unless requireUnlocked prevented it
    if (!this.unlockedTracks.has(id)) {
      this.unlockTrack(id);
    }

    if (options?.manual === true) {
      this._autoMode = false;
    }

    const isSameTrack = this._currentTrackId === id && this._wantMusicPlaying;
    if (isSameTrack && !options?.forceRestart) {
      if (this._unlocked && !this.activePlayer) {
        this.startTrackNow(id, options?.crossfadeSec ?? 0.5);
      }
      this.emitState();
      return;
    }

    this._currentTrackId = id;
    this._wantMusicPlaying = true;

    const defaultFade = this.activePlayer ? 1.25 : 0.45;
    const crossfadeSec = options?.crossfadeSec ?? defaultFade;

    if (this._unlocked && this.ctx && this.ctx.state === 'running') {
      this.startTrackNow(id, crossfadeSec);
    }

    this.emitState();
  }

  /** Step to the next unlocked track (manual mode). */
  playNextTrack(crossfadeSec = 1.0): void {
    const list = this.getUnlockedTracks();
    if (list.length === 0) return;
    const idx = this._currentTrackId ? list.indexOf(this._currentTrackId) : -1;
    const next = list[(idx + 1) % list.length];
    this.playTrack(next, { manual: true, crossfadeSec });
  }

  /** Step to the previous unlocked track (manual mode). */
  playPreviousTrack(crossfadeSec = 1.0): void {
    const list = this.getUnlockedTracks();
    if (list.length === 0) return;
    const idx = this._currentTrackId ? list.indexOf(this._currentTrackId) : 0;
    const prev = list[(idx - 1 + list.length) % list.length];
    this.playTrack(prev, { manual: true, crossfadeSec });
  }

  /** Smoothly fade out and stop background music (leaves zone ambience unaffected). */
  stopMusic(fadeOutSec = 0.8): void {
    this._wantMusicPlaying = false;

    if (this.activePlayer) {
      const old = this.activePlayer;
      this.activePlayer = null;
      this.retirePlayer(old, fadeOutSec);
    }
    this.emitState();
  }

  /**
   * Switch music and zone ambience smoothly based on the current world zone or screen
   * (e.g. 'login', 'tutorial_island', 'lumbridge', 'lumbridge_mill', 'river_lum',
   * 'lumbridge_swamp', 'al_kharid', 'draynor_manor', 'wizards_tower', 'varrock',
   * 'grand_exchange', 'barbarian_village', 'combat').
   */
  setZone(zone: string, options?: SetZoneOptions): void {
    const normalized = zone.trim().toLowerCase();
    this._currentZone = normalized;

    // Update subtle zone ambience smoothly even if user selected a manual music track
    const targetAmbience = this._ambienceOverride ?? resolveAmbienceForZone(normalized);
    this._currentAmbience = targetAmbience;
    if (this._unlocked && this.ambience) {
      this.ambience.setPreset(targetAmbience, options?.crossfadeSec ?? 1.4);
    }

    // Unlock this zone's music track upon visiting it (authentic OSRS behavior!)
    const targetTrack = resolveTrackForZone(normalized);
    this.unlockTrack(targetTrack);

    if (options?.forceAuto) {
      this._autoMode = true;
    }

    if (!this._autoMode) {
      this.emitState();
      return;
    }

    this.playTrack(targetTrack, {
      crossfadeSec: options?.crossfadeSec ?? 1.4,
    });
  }

  // -------------------------------------------------------------------------
  // 250-Player Burst-Protected Procedural SFX Playback
  // -------------------------------------------------------------------------

  /**
   * Trigger a procedural OSRS sound effect (accepts canonical SfxName OR any legacy alias
   * via `resolveSfxName`) with per-SFX cooldown throttling, 250-player category + global
   * burst protection, automatic jingle music ducking, and organic micro-pitch variance.
   */
  playSfx(rawName: SfxName | (string & {}), options?: PlaySfxOptions): boolean {
    const name = resolveSfxName(rawName);
    if (!name) return false;
    if (
      this._muted ||
      this._sfxMuted ||
      this._masterVolume <= 0.0005 ||
      this._sfxVolume <= 0.0005
    ) {
      return false;
    }

    if (!this.ctx) {
      if (!this.ensureAudioGraph()) return false;
    }
    const ctx = this.ctx;
    if (!ctx || !this.sfxMasterGain) return false;

    if (ctx.state === 'suspended') {
      void this.unlock().then((ok) => {
        if (ok) {
          this.playSfx(name, options);
        }
      });
      return false;
    }

    if (ctx.state !== 'running') {
      return false;
    }

    if (!this._unlocked) {
      this._unlocked = true;
      this.detachAutoUnlockListeners();
      if (this._wantMusicPlaying && this._currentTrackId && !this.activePlayer) {
        this.startTrackNow(this._currentTrackId, 0.55);
      }
      if (this._currentAmbience !== 'none') {
        this.ambience?.setPreset(this._currentAmbience, 0.85);
      }
      if (this._fireProximity > 0.02) {
        this.ambience?.setFireProximity(this._fireProximity);
      }
      if (this._waterProximity > 0.02) {
        this.ambience?.setWaterProximity(this._waterProximity);
      }
      if (this._windmillProximity > 0.02) {
        this.ambience?.setWindmillProximity(this._windmillProximity);
      }
      if (this._indoorAttenuation) {
        this.ambience?.setIndoorAttenuation(true);
      }
      this.emitState();
    }

    const now = nowMs();

    // Prevent double-trigger cacophony if server sendSfx + client milestone event fire together!
    if (LEVEL_UP_FAMILY.has(name)) {
      if (now - this.lastLevelUpFanfareMs < 480) return false;
      this.lastLevelUpFanfareMs = now;
    } else if (name === 'quest_complete') {
      if (now - this.lastQuestFanfareMs < 550) return false;
      this.lastQuestFanfareMs = now;
    }

    const isPriority = PRIORITY_SFX.has(name);
    const category = SFX_CATEGORIES[name];

    // 1. Per-SFX cooldown throttle
    if (!options?.bypassThrottle) {
      const last = this.lastSfxTimeMs.get(name) ?? -Infinity;
      const cooldown = SFX_COOLDOWNS_MS[name] ?? 45;
      if (now - last < cooldown) {
        return false;
      }
    }

    // 2. Prune sliding 120ms burst window
    while (
      this.recentSfxEntries.length > 0 &&
      now - this.recentSfxEntries[0].timeMs > GLOBAL_BURST_WINDOW_MS
    ) {
      this.recentSfxEntries.shift();
    }

    // 3. Global & per-category burst caps (keeps 250-player crowded hubs & raids crystal clear!)
    if (!isPriority && !options?.bypassThrottle) {
      if (this.recentSfxEntries.length >= GLOBAL_BURST_MAX) {
        return false;
      }
      let catCount = 0;
      const catCap = CATEGORY_BURST_CAP[category];
      for (const entry of this.recentSfxEntries) {
        if (entry.category === category) catCount++;
      }
      if (catCount >= catCap) {
        return false;
      }
    }

    this.lastSfxTimeMs.set(name, now);
    this.recentSfxEntries.push({ timeMs: now, category });

    const volume = clamp(options?.volume ?? 1.0, 0, 1);
    if (volume <= 0.001) return false;

    // 4. Automatically duck background music during musical jingles to prevent key clashes!
    const duckDur = JINGLE_DUCK_DURATIONS_SEC[name];
    if (duckDur !== undefined) {
      this.duckMusic(duckDur, 0.08);
    }

    const pan = clamp(options?.pan ?? 0, -1, 1);
    const pitchScale = clamp(options?.pitchScale ?? getOrganicPitchScale(name), 0.5, 2.0);

    synthesizeSfx(name, {
      ctx,
      destination: this.sfxMasterGain,
      reverbSend: this.sfxConvolver,
      time: ctx.currentTime + 0.003,
      volume,
      pan,
      pitchScale,
    });

    return true;
  }

  // -------------------------------------------------------------------------
  // HUD Query & Subscription API
  // -------------------------------------------------------------------------

  /** List music tracks with metadata for the HUD Music Player tab (32 F2P by default). */
  getTrackList(options?: { includeBonus?: boolean }): readonly MusicTrackMeta[] {
    return options?.includeBonus ? ALL_MUSIC_TRACK_LIST : MUSIC_TRACK_LIST;
  }

  /** Metadata of the currently selected/playing track, or null if none selected. */
  getCurrentTrack(): MusicTrackMeta | null {
    if (!this._currentTrackId) return null;
    const t = MUSIC_TRACKS[this._currentTrackId];
    return t ? toTrackMeta(t) : null;
  }

  /** Snapshot of the entire AudioEngine state for HUD Music & Audio Settings tabs. */
  getState(): AudioEngineState {
    const unlocked = this.getUnlockedTracks();
    return {
      unlocked: this._unlocked,
      muted: this._muted,
      musicMuted: this._musicMuted,
      sfxMuted: this._sfxMuted,
      ambienceMuted: this._ambienceMuted,
      masterVolume: this._masterVolume,
      musicVolume: this._musicVolume,
      sfxVolume: this._sfxVolume,
      ambienceVolume: this._ambienceVolume,
      isPlayingMusic: this._wantMusicPlaying && this._unlocked && this.activePlayer !== null,
      currentTrackId: this._currentTrackId,
      currentTrack: this.getCurrentTrack(),
      currentZone: this._currentZone,
      autoMode: this._autoMode,
      loopMode: this._loopMode,
      shuffleMode: this._shuffleMode,
      areaMode: this._areaMode,
      ambienceEnabled: this._ambienceEnabled,
      currentAmbience: this._currentAmbience,
      unlockedTracks: unlocked,
      unlockedCount: unlocked.length,
      totalTracks: F2P_MUSIC_TRACK_IDS.length,
    };
  }

  /** Subscribe to audio state updates (returns an unsubscribe function). */
  subscribe(listener: AudioStateListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Cleanly tear down timers, listeners, and WebAudio resources. */
  dispose(): void {
    this.detachAutoUnlockListeners();

    if (this.ambience) {
      this.ambience.dispose();
      this.ambience = null;
    }

    if (this.activePlayer) {
      this.activePlayer.stopImmediate();
      this.activePlayer = null;
    }
    for (const player of this.fadingPlayers) {
      player.stopImmediate();
    }
    this.fadingPlayers.clear();
    this.listeners.clear();
    this.unlockListeners.clear();
    this.lastSfxTimeMs.clear();
    this.recentSfxEntries.length = 0;

    for (const node of this.masterNodes) {
      try {
        node.disconnect();
      } catch {
        // Already disconnected
      }
    }
    this.masterNodes.length = 0;

    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterGain = null;
    this.musicMasterGain = null;
    this.musicDuckGain = null;
    this.sfxMasterGain = null;
    this.ambienceMasterGain = null;
    this.musicConvolver = null;
    this.sfxConvolver = null;
    this._unlocked = false;
  }

  // -------------------------------------------------------------------------
  // Internal Audio Graph & Lifecycle Helpers
  // -------------------------------------------------------------------------

  private ensureAudioGraph(): boolean {
    if (this.ctx) return true;
    const AudioCtx = getAudioContextConstructor();
    if (!AudioCtx) return false;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Master bus with soft-knee limiter/compressor to guarantee zero clipping at 250 players
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -10;
      compressor.knee.value = 18;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.14;

      const masterGain = ctx.createGain();
      const musicMasterGain = ctx.createGain();
      const musicDuckGain = ctx.createGain();
      musicDuckGain.gain.setValueAtTime(1.0, ctx.currentTime);
      const sfxMasterGain = ctx.createGain();
      const ambienceMasterGain = ctx.createGain();

      // Shared retro 2007 stone-hall stereo impulse response feeding 3 isolated convolvers
      // so Music, SFX, and Ambience volume sliders are 100% independent (including reverb tails!)
      const hallImpulse = createHallReverbImpulse(ctx);

      const musicConvolver = ctx.createConvolver();
      musicConvolver.buffer = hallImpulse;
      musicConvolver.connect(musicDuckGain);
      musicDuckGain.connect(musicMasterGain);

      const sfxConvolver = ctx.createConvolver();
      sfxConvolver.buffer = hallImpulse;
      const sfxReverbReturn = ctx.createGain();
      sfxReverbReturn.gain.value = 0.34;
      sfxConvolver.connect(sfxReverbReturn);
      sfxReverbReturn.connect(sfxMasterGain);

      const ambienceConvolver = ctx.createConvolver();
      ambienceConvolver.buffer = hallImpulse;
      const ambienceReverbReturn = ctx.createGain();
      ambienceReverbReturn.gain.value = 0.32;
      ambienceConvolver.connect(ambienceReverbReturn);
      ambienceReverbReturn.connect(ambienceMasterGain);

      musicMasterGain.connect(compressor);
      sfxMasterGain.connect(compressor);
      ambienceMasterGain.connect(compressor);
      compressor.connect(masterGain);
      masterGain.connect(ctx.destination);

      this.masterGain = masterGain;
      this.musicMasterGain = musicMasterGain;
      this.musicDuckGain = musicDuckGain;
      this.sfxMasterGain = sfxMasterGain;
      this.ambienceMasterGain = ambienceMasterGain;
      this.musicConvolver = musicConvolver;
      this.sfxConvolver = sfxConvolver;

      this.ambience = new AmbienceController(
        ctx,
        ambienceMasterGain,
        ambienceConvolver,
        this._ambienceEnabled,
        this._ambienceVolume,
      );

      this.masterNodes.push(
        compressor,
        masterGain,
        musicMasterGain,
        musicDuckGain,
        sfxMasterGain,
        ambienceMasterGain,
        musicConvolver,
        sfxConvolver,
        sfxReverbReturn,
        ambienceConvolver,
        ambienceReverbReturn,
      );

      this.applyGainParameters(true);
      return true;
    } catch {
      return false;
    }
  }

  private startTrackNow(id: MusicTrackId, crossfadeSec: number): void {
    if (!this.ctx || !this.musicDuckGain || !this.musicConvolver) return;
    const track = MUSIC_TRACKS[id];
    if (!track) return;

    const fade = clamp(crossfadeSec, 0.05, 5.0);

    if (this.activePlayer) {
      const previous = this.activePlayer;
      this.activePlayer = null;
      this.retirePlayer(previous, fade);
    }

    const nextPlayer = new TrackPlayer(
      this.ctx,
      track,
      this.musicDuckGain,
      this.musicConvolver,
      () => this.handleTrackCycleComplete(id),
    );
    this.activePlayer = nextPlayer;
    nextPlayer.start(fade);
  }

  private handleTrackCycleComplete(finishedId: MusicTrackId): boolean {
    if (!this._wantMusicPlaying) return false;

    // 1. Shuffle mode: pick a different unlocked F2P track smoothly
    if (this._shuffleMode) {
      const unlocked = this.getUnlockedTracks().filter((id) => id !== finishedId);
      if (unlocked.length > 0) {
        const pick = unlocked[Math.floor(Math.random() * unlocked.length)];
        this.playTrack(pick, { crossfadeSec: 1.4 });
        return true;
      }
      return false;
    }

    // 2. Modern OSRS Area Mode in Auto mode: smoothly rotate regional playlist!
    if (this._autoMode && this._areaMode === 'modern' && this._currentZone) {
      const pool = getTracksForZone(this._currentZone).filter((id) => isF2pTrackId(id));
      if (pool.length > 1) {
        const curIdx = pool.indexOf(finishedId);
        const nextId = pool[(curIdx + 1) % pool.length];
        if (nextId !== finishedId) {
          this.playTrack(nextId, { crossfadeSec: 1.5 });
          return true;
        }
      }
    }

    // 3. Non-loop mode: advance to next unlocked track cleanly
    if (!this._loopMode) {
      const unlocked = this.getUnlockedTracks();
      if (unlocked.length > 1) {
        const idx = unlocked.indexOf(finishedId);
        const nextId = unlocked[(idx + 1) % unlocked.length];
        this.playTrack(nextId, { crossfadeSec: 1.3 });
        return true;
      }
    }

    // Default: seamless classic 2007 OSRS loop!
    return false;
  }

  private retirePlayer(player: TrackPlayer, fadeOutSec: number): void {
    this.fadingPlayers.add(player);
    player.fadeOutAndStop(fadeOutSec);
    setTimeout(() => {
      this.fadingPlayers.delete(player);
    }, Math.ceil((fadeOutSec + 0.35) * 1000));
  }

  private applyGainParameters(immediate = false): void {
    if (
      !this.ctx ||
      !this.masterGain ||
      !this.musicMasterGain ||
      !this.sfxMasterGain ||
      !this.ambienceMasterGain
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    const targetMaster = this._muted ? 0 : perceptualGain(this._masterVolume) * 0.92;
    const targetMusic = this._musicMuted ? 0 : perceptualGain(this._musicVolume) * 0.78;
    const targetSfx = this._sfxMuted ? 0 : perceptualGain(this._sfxVolume) * 0.95;
    const targetAmbience = this._ambienceEnabled && !this._ambienceMuted ? 1.0 : 0.0;

    if (immediate) {
      this.masterGain.gain.setValueAtTime(targetMaster, now);
      this.musicMasterGain.gain.setValueAtTime(targetMusic, now);
      this.sfxMasterGain.gain.setValueAtTime(targetSfx, now);
      this.ambienceMasterGain.gain.setValueAtTime(targetAmbience, now);
      return;
    }

    // 15ms RC exponential smoothing via setTargetAtTime — zero clicks/pops while dragging 0-100% sliders!
    const timeConstant = 0.015;
    smoothGainRamp(this.masterGain.gain, targetMaster, now, timeConstant);
    smoothGainRamp(this.musicMasterGain.gain, targetMusic, now, timeConstant);
    smoothGainRamp(this.sfxMasterGain.gain, targetSfx, now, timeConstant);
    smoothGainRamp(this.ambienceMasterGain.gain, targetAmbience, now, timeConstant);
  }

  private attachAutoUnlockListeners(): void {
    if (this.autoUnlockAttached || typeof window === 'undefined') return;
    this.autoUnlockAttached = true;
    const opts: AddEventListenerOptions = { capture: true, passive: true };
    window.addEventListener('pointerdown', this.handleAutoUnlock, opts);
    window.addEventListener('keydown', this.handleAutoUnlock, opts);
    window.addEventListener('touchstart', this.handleAutoUnlock, opts);
    window.addEventListener('click', this.handleAutoUnlock, opts);
  }

  private detachAutoUnlockListeners(): void {
    if (!this.autoUnlockAttached || typeof window === 'undefined') return;
    this.autoUnlockAttached = false;
    const opts: EventListenerOptions = { capture: true };
    window.removeEventListener('pointerdown', this.handleAutoUnlock, opts);
    window.removeEventListener('keydown', this.handleAutoUnlock, opts);
    window.removeEventListener('touchstart', this.handleAutoUnlock, opts);
    window.removeEventListener('click', this.handleAutoUnlock, opts);
  }

  private emitState(): void {
    if (this.listeners.size === 0) return;
    const snapshot = this.getState();
    for (const listener of this.listeners) {
      try {
        listener(snapshot);
      } catch {
        // Isolate listener exceptions so audio never breaks
      }
    }
  }

  private loadPreferences(): void {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage?.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as PersistedPrefs;
      if (typeof parsed.masterVolume === 'number') {
        this._masterVolume = clamp(parsed.masterVolume, 0, 1);
      }
      if (typeof parsed.musicVolume === 'number') {
        this._musicVolume = clamp(parsed.musicVolume, 0, 1);
      }
      if (typeof parsed.sfxVolume === 'number') {
        this._sfxVolume = clamp(parsed.sfxVolume, 0, 1);
      }
      if (typeof parsed.ambienceVolume === 'number') {
        this._ambienceVolume = clamp(parsed.ambienceVolume, 0, 1);
      }
      if (typeof parsed.muted === 'boolean') {
        this._muted = parsed.muted;
      }
      if (typeof parsed.musicMuted === 'boolean') {
        this._musicMuted = parsed.musicMuted;
      }
      if (typeof parsed.sfxMuted === 'boolean') {
        this._sfxMuted = parsed.sfxMuted;
      }
      if (typeof parsed.ambienceMuted === 'boolean') {
        this._ambienceMuted = parsed.ambienceMuted;
      }
      if (typeof parsed.ambienceEnabled === 'boolean') {
        this._ambienceEnabled = parsed.ambienceEnabled;
      }
      if (typeof parsed.loopMode === 'boolean') {
        this._loopMode = parsed.loopMode;
      }
      if (typeof parsed.shuffleMode === 'boolean') {
        this._shuffleMode = parsed.shuffleMode;
      }
      if (parsed.areaMode === 'classic' || parsed.areaMode === 'modern') {
        this._areaMode = parsed.areaMode;
      }
      if (Array.isArray(parsed.unlockedTracks)) {
        for (const id of parsed.unlockedTracks) {
          if (typeof id === 'string' && isValidTrackId(id)) {
            this.unlockedTracks.add(id);
          }
        }
      }
    } catch {
      // Ignore storage errors (private browsing / sandbox)
    }
  }

  private savePreferences(): void {
    if (typeof window === 'undefined') return;
    try {
      const payload: PersistedPrefs = {
        masterVolume: this._masterVolume,
        musicVolume: this._musicVolume,
        sfxVolume: this._sfxVolume,
        ambienceVolume: this._ambienceVolume,
        muted: this._muted,
        musicMuted: this._musicMuted,
        sfxMuted: this._sfxMuted,
        ambienceMuted: this._ambienceMuted,
        ambienceEnabled: this._ambienceEnabled,
        loopMode: this._loopMode,
        shuffleMode: this._shuffleMode,
        areaMode: this._areaMode,
        unlockedTracks: this.getUnlockedTracks() as string[],
      };
      window.localStorage?.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }
  }
}

/** Shared singleton AudioEngine instance for direct import across client modules. */
export const audioEngine = AudioEngine.getInstance();
